import {
  getLeagueTier,
  getLeagueWealthTier,
  getPairedLeague,
} from './constants';
import {
  blankCareerStats,
  calculateReleaseClause,
  calculateSquadWageBill,
  calculateWeeklyWage,
  clamp,
  playerAvgRating,
  recalculatePlayerMarketValue,
} from './generator';
import type { RNG } from './rng';
import type {
  Club,
  LeagueEntry,
  LoanAgreementRecord,
  Player,
  SeasonStats,
  WeeklyNewsEvent,
} from '../types/gcff';

const MIN_KEEP_LOAN_OUT = 19;
const MAX_LOAN_IN_SQUAD = 28;
const MAX_LOANEES_IN_PER_CLUB = 3;

const LOAN_MIN_POS_DEPTH: Record<string, number> = {
  GK: 2,
  CB: 3,
  LB: 1,
  RB: 1,
  CDM: 1,
  CM: 2,
  CAM: 1,
  LW: 1,
  RW: 1,
  ST: 2,
};

export interface LoanExecutedEvent {
  record: LoanAgreementRecord;
  player: Player;
  fromClub: string;
  fromLg: string;
  toClub: string;
  toLg: string;
  wageSplitPct: number;
  loanFeeM: number;
  optionToBuyM: number | null;
  reason: string;
}

export interface LoanRecalledEvent {
  record: LoanAgreementRecord;
  player: Player;
  parentClub: string;
  parentLg: string;
  loanClub: string;
  loanLg: string;
  reason: string;
}

export interface LoanResolvedEvent {
  record: LoanAgreementRecord;
  player: Player;
  outcome: 'RETURNED' | 'OPTION_EXERCISED';
  parentClub: string;
  loanClub: string;
  feePaidM?: number;
}

export function isPlayerOnLoan(p: Player): boolean {
  return Boolean(p.loan_info?.active);
}

export function findClubInDb(
  db: Record<string, LeagueEntry>,
  clubName: string,
  preferredLg?: string
): { lg: string; club: Club; tier: 1 | 2 } | null {
  if (preferredLg && db[preferredLg]?.clubs?.[clubName]) {
    return {
      lg: preferredLg,
      club: db[preferredLg].clubs[clubName],
      tier: getLeagueTier(preferredLg, db[preferredLg]),
    };
  }
  for (const [lgCode, lgInfo] of Object.entries(db)) {
    if (lgInfo.clubs?.[clubName]) {
      return {
        lg: lgCode,
        club: lgInfo.clubs[clubName],
        tier: getLeagueTier(lgCode, lgInfo),
      };
    }
  }
  return null;
}

function getPosStarterOvr(players: Player[], position: string): number {
  const same = players
    .filter((p) => p.position === position)
    .sort((a, b) => b.overall - a.overall);
  const need = position === 'CB' || position === 'CM' ? 2 : 1;
  if (!same.length) return 58;
  const slice = same.slice(0, need);
  return slice.reduce((s, p) => s + p.overall, 0) / slice.length;
}

function fitPosCount(players: Player[], position: string): number {
  return players.filter(
    (p) =>
      p.position === position &&
      !p.career_ending_injury &&
      (p.season_stats?.injured_weeks || 0) <= 0
  ).length;
}

function activeLoaneesInCount(club: Club): number {
  return (club.players || []).filter((p) => p.loan_info?.active).length;
}

function isStarterForClub(club: Club, p: Player): boolean {
  const need = p.position === 'CB' || p.position === 'CM' ? 2 : 1;
  const ranked = club.players
    .filter((pl) => pl.position === p.position && !pl.career_ending_injury)
    .sort((a, b) => b.overall - a.overall);
  return ranked.slice(0, need).some((s) => s === p || (s.id && s.id === p.id));
}

export function runLoanMarketWindow(
  db: Record<string, LeagueEntry>,
  season: number,
  windowName: 'Summer' | 'Winter',
  week: number,
  rng: RNG,
  options?: {
    maxLoans?: number;
    seasonLoansLog?: LoanAgreementRecord[];
    touchedClubsOut?: Set<Club>;
    onLoanExecuted?: (ev: LoanExecutedEvent) => void;
  }
): number {
  const maxLoans = options?.maxLoans ?? (windowName === 'Summer' ? 26 : 16);
  const isSummer = windowName === 'Summer';

  // Gather candidate borrowers with positional starter needs, depth shortages, or austerity targets
  interface BorrowerSlot {
    lg: string;
    cname: string;
    club: Club;
    tier: 1 | 2;
    wealth: number;
    targetPos: string;
    starterOvr: number;
    needScore: number;
    reasonTag: string;
  }

  const borrowerSlots: BorrowerSlot[] = [];
  const lenderList: Array<{ lg: string; cname: string; club: Club; tier: 1 | 2; wealth: number }> = [];

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    const tier = getLeagueTier(lgCode, lgInfo);
    const wealth = getLeagueWealthTier(lgCode, lgInfo);
    for (const [cname, club] of Object.entries(lgInfo.clubs)) {
      lenderList.push({ lg: lgCode, cname, club, tier, wealth });
      const squad = club.players || [];
      if (squad.length >= MAX_LOAN_IN_SQUAD) continue;
      if (activeLoaneesInCount(club) >= MAX_LOANEES_IN_PER_CLUB) continue;

      const stance = club.manager?.season_plan?.financialStance;
      const fin = club.finances;
      const tightBudget =
        stance === 'FFP_AUSTERITY' ||
        Boolean(fin && fin.transfer_budget < (tier === 2 ? 2.5 : 10));

      const byPos: Record<string, Player[]> = {};
      for (const p of squad) {
        if (!byPos[p.position]) byPos[p.position] = [];
        byPos[p.position].push(p);
      }

      const candidatePositions = ['ST', 'CM', 'CB', 'LW', 'RW', 'CAM', 'CDM', 'LB', 'RB', 'GK'];
      for (const pos of candidatePositions) {
        const list = byPos[pos] || [];
        const fit = fitPosCount(squad, pos);
        const minReq = LOAN_MIN_POS_DEPTH[pos] ?? 1;
        const stOvr = getPosStarterOvr(squad, pos);
        const shortage = Math.max(0, minReq - fit);
        const plannedUrgency = club.manager?.season_plan?.recruitmentPriorities?.find(
          (rp) => rp.position === pos
        )?.urgency;

        let needScore = 0;
        let reasonTag = 'First-Team Minutes & Cover';
        if (shortage > 0) {
          needScore += shortage * 5.5;
          reasonTag = 'Injury / Depth Cover';
        }
        if (plannedUrgency === 'Critical') {
          needScore += 4.2;
          reasonTag = tightBudget ? 'FFP Budget Cover' : 'Squad Cover Loan';
        } else if (plannedUrgency === 'High') {
          needScore += 2.6;
        }
        const tierBaseline = tier === 2 ? 67 : 75;
        if (stOvr < tierBaseline) {
          needScore += (tierBaseline - stOvr) * 0.45;
          if (reasonTag === 'First-Team Minutes & Cover' && tightBudget) {
            reasonTag = 'FFP Budget Cover';
          }
        }
        if (tightBudget) needScore += 1.6;
        if (needScore >= 2.2) {
          borrowerSlots.push({
            lg: lgCode,
            cname,
            club,
            tier,
            wealth,
            targetPos: pos,
            starterOvr: stOvr,
            needScore: needScore + rng.uniform(-0.8, 0.8),
            reasonTag,
          });
        }
      }
    }
  }

  borrowerSlots.sort((a, b) => b.needScore - a.needScore);
  rng.shuffle(lenderList);

  // Build eligible loan-out candidates (blocked wonderkids & fringe depth)
  const loanOutEligible = (
    lender: { lg: string; cname: string; club: Club; tier: 1 | 2 },
    p: Player,
    targetPos: string
  ): { ok: boolean; priority: number; reason: string } => {
    if (p.position !== targetPos) return { ok: false, priority: 0, reason: '' };
    if (p.loan_info?.active || p.pending_transfer) return { ok: false, priority: 0, reason: '' };
    if (p.career_ending_injury || p.retiring_at_contract_end) return { ok: false, priority: 0, reason: '' };
    if ((p.season_stats?.injured_weeks || 0) >= 6) return { ok: false, priority: 0, reason: '' };
    if ((p.contract_years_remaining ?? 0) <= 0) return { ok: false, priority: 0, reason: '' }; // Bosman stays for permanent market
    if (p.is_captain) return { ok: false, priority: 0, reason: '' };
    if ((p.career_stats?.loan_spells || []).some((ls) => ls.season === season)) {
      return { ok: false, priority: 0, reason: '' };
    }
    if ((p.career_stats?.transfers || []).some((t) => t.season === season)) {
      return { ok: false, priority: 0, reason: '' };
    }
    if (lender.club.players.length <= MIN_KEEP_LOAN_OUT) return { ok: false, priority: 0, reason: '' };

    const posDepth = lender.club.players.filter(
      (sp) => sp.position === p.position && !sp.loan_info?.active && (sp.season_stats?.injured_weeks || 0) <= 2
    ).length;
    const minReq = LOAN_MIN_POS_DEPTH[p.position] ?? 1;
    if (posDepth <= minReq) return { ok: false, priority: 0, reason: '' };

    const isStarter = isStarterForClub(lender.club, p);
    if (isStarter) return { ok: false, priority: 0, reason: '' };

    const potGap = (p.potential ?? p.overall) - p.overall;
    const appsSoFar = p.season_stats?.apps || 0;
    const minsSoFar = p.season_stats?.minutes || 0;

    // 1) Youth Development Loan: high-potential young player blocked behind starter lacking minutes
    if (p.age <= 23 && (potGap >= 4 || (p.potential ?? p.overall) >= (lender.tier === 1 ? 80 : 73))) {
      const blockedWinter = !isSummer && appsSoFar <= 6 && minsSoFar <= 420;
      const blockedSummer = isSummer && posDepth >= minReq + 1;
      if (blockedWinter || blockedSummer || potGap >= 5) {
        const prio =
          potGap * 1.4 +
          (23 - p.age) * 0.6 +
          (posDepth - minReq) * 1.8 +
          (!isSummer && appsSoFar <= 3 ? 3.5 : 0);
        return { ok: true, priority: prio, reason: 'Youth Development Pathway' };
      }
    }

    // 2) Fringe / Surplus Rotational Loan (age <= 28 seeking minutes or wage relief)
    if (p.age <= 28 && posDepth >= minReq + 1 && (isSummer || appsSoFar <= 5)) {
      if (p.squad_role === 'Generational' || p.squad_role === 'Star') {
        return { ok: false, priority: 0, reason: '' };
      }
      return {
        ok: true,
        priority: 2.0 + (posDepth - minReq) * 1.5,
        reason: 'First-Team Minutes',
      };
    }

    return { ok: false, priority: 0, reason: '' };
  };

  let loansDone = 0;
  const borrowedThisPass = new Set<string>();
  const loanedOutByClub: Record<string, number> = {};

  for (const bSlot of borrowerSlots) {
    if (loansDone >= maxLoans) break;
    if (borrowedThisPass.has(bSlot.cname)) continue;
    if (bSlot.club.players.length >= MAX_LOAN_IN_SQUAD) continue;
    if (activeLoaneesInCount(bSlot.club) >= MAX_LOANEES_IN_PER_CLUB) continue;

    let bestCandidate: {
      lender: (typeof lenderList)[number];
      p: Player;
      score: number;
      reason: string;
      wageSplitPct: number;
      loanFeeM: number;
      optionToBuyM: number | null;
    } | null = null;

    const pairedCode = getPairedLeague(bSlot.lg, db[bSlot.lg]);
    const sameNationPreferred = (lg: string) => lg === bSlot.lg || lg === pairedCode;

    for (const lender of lenderList) {
      if (lender.cname === bSlot.cname) continue;
      if ((loanedOutByClub[lender.cname] || 0) >= 3) continue;
      if (lender.club.players.length <= MIN_KEEP_LOAN_OUT) continue;

      // Realistic loan flow: don't loan stars down only to sit, and prefer same-tier or higher-tier -> lower-tier
      if (lender.tier === 2 && bSlot.tier === 1 && lender.club.reputation < 3.0) {
        // Tier 2 -> Tier 1 loans are rare unless exceptional talent
        if (rng.random() < 0.75) continue;
      }

      for (const p of lender.club.players) {
        const elig = loanOutEligible(lender, p, bSlot.targetPos);
        if (!elig.ok) continue;

        // Quality fit: borrower actually needs/uses the player (will play meaningful minutes!)
        const diffFromStarter = p.overall - bSlot.starterOvr;
        if (bSlot.tier === 1 && p.overall < 67) continue;
        if (bSlot.tier === 2 && p.overall < 59) continue;
        if (bSlot.tier === 2 && p.overall >= 80) continue; // Elite stars don't drop to Tier 2 on loan
        if (diffFromStarter < -4) continue; // Borrower wants someone who can push for minutes

        const curWage =
          p.weekly_wage ??
          calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age, lender.club.reputation, lender.wealth);
        // Wage share borrower covers
        let wageSplitPct = 0.75;
        if (bSlot.tier === 2 && lender.tier === 1) wageSplitPct = 0.5;
        else if (bSlot.wealth < lender.wealth * 0.8) wageSplitPct = 0.6;
        else if (p.age <= 21 && (p.potential ?? p.overall) >= 82) wageSplitPct = 0.65;
        else if (bSlot.reasonTag === 'Injury / Depth Cover') wageSplitPct = 0.85;

        const borrowerWageCostK = Math.max(1, Math.round(curWage * wageSplitPct));
        const bFin = bSlot.club.finances;
        if (bFin && bFin.weekly_wage_bill + borrowerWageCostK > bFin.wage_budget * 1.04) {
          continue;
        }

        // Loan fee
        let loanFeeM = 0;
        const valM = Math.max(0.5, (p.market_value || 2_000_000) / 1_000_000);
        if (bSlot.tier === 1 && p.overall >= 74 && bSlot.club.manager?.season_plan?.financialStance !== 'FFP_AUSTERITY') {
          loanFeeM = Math.round(Math.min(2.8, Math.max(0.3, valM * 0.06)) * 10) / 10;
        } else if (bSlot.tier === 2 && lender.tier === 1 && p.overall >= 71) {
          loanFeeM = Math.round(Math.min(0.6, valM * 0.025) * 10) / 10;
        }
        if (bFin && loanFeeM > 0 && (loanFeeM > bFin.transfer_budget * 0.45 || bFin.balance - loanFeeM < 1.0)) {
          loanFeeM = 0;
        }

        // Option to buy: rare for elite youth wonderkids; common for rotation/surplus loanees
        const isProtectedWonderkid =
          p.age <= 22 && ((p.potential ?? p.overall) >= 83 || lender.club.board?.culture === 'ACADEMY_FACTORY');
        let optionToBuyM: number | null = null;
        if (!isProtectedWonderkid && p.overall >= 65 && rng.random() < 0.45) {
          optionToBuyM = Math.round(Math.max(1.0, valM * rng.uniform(0.88, 1.12)) * 10) / 10;
        }

        const natBonus = sameNationPreferred(lender.lg) ? 2.4 : 0;
        const playingTimeGuarantee = diffFromStarter >= -1 ? 3.4 : 1.0;
        const score =
          elig.priority +
          playingTimeGuarantee +
          natBonus +
          (diffFromStarter >= 1 ? 2.0 : 0) +
          rng.uniform(-0.8, 0.8);

        if (!bestCandidate || score > bestCandidate.score) {
          bestCandidate = {
            lender,
            p,
            score,
            reason: bSlot.reasonTag === 'Injury / Depth Cover' ? 'Injury / Depth Cover' : elig.reason,
            wageSplitPct,
            loanFeeM,
            optionToBuyM,
          };
        }
      }
    }

    if (!bestCandidate) continue;

    const { lender, p, wageSplitPct, loanFeeM, optionToBuyM, reason } = bestCandidate;
    const origWage =
      p.weekly_wage ??
      calculateWeeklyWage(p.overall, p.squad_role || 'Squad', p.age, lender.club.reputation, lender.wealth);
    const loanWage = Math.max(1, Math.round(origWage * wageSplitPct));

    // Move player physically to borrowing club for the season
    const idx = lender.club.players.indexOf(p);
    if (idx === -1) continue;
    lender.club.players.splice(idx, 1);
    bSlot.club.players.push(p);

    p.weekly_wage = loanWage;
    p.loan_info = {
      active: true,
      parentClub: lender.cname,
      parentLeague: lender.lg,
      loanClub: bSlot.cname,
      loanLeague: bSlot.lg,
      startSeason: season,
      startWeek: week,
      endSeason: season,
      window: windowName,
      wageSplitPct,
      originalWeeklyWage: origWage,
      loanFeeM,
      optionToBuyM,
      recallEligible: true,
      canPlayAgainstParent: false,
      reason,
    };

    p.attributes.Moral = clamp((p.attributes.Moral ?? 75) + 4, 28, 99);
    p.morale_drivers = [
      ...(p.morale_drivers || []).filter((d) => d.id !== 'loan_move'),
      {
        id: 'loan_move',
        label: 'Loan Opportunity',
        delta: 4,
        impact: 'positive',
        detail: `Joined ${bSlot.cname} on ${windowName} loan from ${lender.cname} (${reason}).`,
      },
    ];

    // Financial settlement (loan fee + updated wage bills)
    if (loanFeeM > 0) {
      if (bSlot.club.finances) {
        bSlot.club.finances.balance = Math.round((bSlot.club.finances.balance - loanFeeM) * 100) / 100;
        bSlot.club.finances.transfer_budget = Math.round(Math.max(0, bSlot.club.finances.transfer_budget - loanFeeM) * 100) / 100;
        bSlot.club.finances.season_expenses.transfer_fees =
          Math.round((bSlot.club.finances.season_expenses.transfer_fees + loanFeeM) * 100) / 100;
      }
      if (lender.club.finances) {
        lender.club.finances.balance = Math.round((lender.club.finances.balance + loanFeeM) * 100) / 100;
        lender.club.finances.season_revenue.player_sales =
          Math.round((lender.club.finances.season_revenue.player_sales + loanFeeM) * 100) / 100;
      }
    }
    if (bSlot.club.finances) {
      bSlot.club.finances.weekly_wage_bill = calculateSquadWageBill(
        bSlot.club.players,
        bSlot.club.finances.league_wealth_tier
      );
    }
    if (lender.club.finances) {
      lender.club.finances.weekly_wage_bill = calculateSquadWageBill(
        lender.club.players,
        lender.club.finances.league_wealth_tier
      );
    }

    const record: LoanAgreementRecord = {
      id: `loan_${season}_${windowName}_${p.id || p.name}_${bSlot.cname}`,
      season,
      window: windowName,
      playerId: p.id || p.name,
      playerName: p.name,
      position: p.position,
      ovr: p.overall,
      potential: p.potential ?? p.overall,
      age: p.age,
      from: lender.cname,
      from_lg: lender.lg,
      from_tier: lender.tier,
      to: bSlot.cname,
      to_lg: bSlot.lg,
      to_tier: bSlot.tier,
      wageSplitPct,
      loanFeeM,
      optionToBuyM,
      reason,
      status: 'ACTIVE',
    };

    p.career_stats = p.career_stats || blankCareerStats();
    p.career_stats.loan_spells = p.career_stats.loan_spells || [];
    p.career_stats.loan_spells.push(record);

    options?.seasonLoansLog?.push(record);
    options?.touchedClubsOut?.add(lender.club);
    options?.touchedClubsOut?.add(bSlot.club);
    borrowedThisPass.add(bSlot.cname);
    loanedOutByClub[lender.cname] = (loanedOutByClub[lender.cname] || 0) + 1;
    loansDone++;

    options?.onLoanExecuted?.({
      record,
      player: p,
      fromClub: lender.cname,
      fromLg: lender.lg,
      toClub: bSlot.cname,
      toLg: bSlot.lg,
      wageSplitPct,
      loanFeeM,
      optionToBuyM,
      reason,
    });
  }

  return loansDone;
}

export function evaluateWinterLoanRecalls(
  db: Record<string, LeagueEntry>,
  season: number,
  maxRecalls = 6,
  options?: {
    seasonLoansLog?: LoanAgreementRecord[];
    touchedClubsOut?: Set<Club>;
    onRecalled?: (ev: LoanRecalledEvent) => void;
  }
): number {
  let recalled = 0;

  for (const [loanLg, lgInfo] of Object.entries(db)) {
    for (const [loanCname, loanClub] of Object.entries(lgInfo.clubs)) {
      if (recalled >= maxRecalls) break;
      const toRecall: Player[] = [];
      for (const p of loanClub.players) {
        if (recalled + toRecall.length >= maxRecalls) break;
        const li = p.loan_info;
        if (!li?.active || !li.recallEligible || li.window === 'Winter') continue;
        const parentFound = findClubInDb(db, li.parentClub, li.parentLeague);
        if (!parentFound) continue;
        if (parentFound.club.players.length >= 28) continue;

        const apps = p.season_stats?.apps || 0;
        const injWeeks = p.season_stats?.injured_weeks || 0;
        const starvedOfMinutes = apps <= 3 && injWeeks <= 3;
        const parentFitDepth = fitPosCount(parentFound.club.players, p.position);
        const parentInjuryCrisis = parentFitDepth <= 1 && p.overall >= 70;

        if (!starvedOfMinutes && !parentInjuryCrisis) continue;

        const reason = starvedOfMinutes
          ? `Lack of minutes (${apps} apps) — recalled to protect development`
          : `Injury crisis cover at ${li.parentClub}`;

        toRecall.push(p);
        const idx = loanClub.players.indexOf(p);
        if (idx !== -1) loanClub.players.splice(idx, 1);
        parentFound.club.players.push(p);

        p.weekly_wage = li.originalWeeklyWage;
        p.loan_info = null;
        recalculatePlayerMarketValue(p);

        if (loanClub.finances) {
          loanClub.finances.weekly_wage_bill = calculateSquadWageBill(
            loanClub.players,
            loanClub.finances.league_wealth_tier
          );
        }
        if (parentFound.club.finances) {
          parentFound.club.finances.weekly_wage_bill = calculateSquadWageBill(
            parentFound.club.players,
            parentFound.club.finances.league_wealth_tier
          );
        }

        const spell = (p.career_stats?.loan_spells || [])
          .slice()
          .reverse()
          .find((ls) => ls.season === season && ls.status === 'ACTIVE');
        if (spell) {
          spell.status = 'RECALLED';
          spell.appsAtLoanClub = apps;
          spell.goalsAtLoanClub = p.season_stats?.goals || 0;
          spell.assistsAtLoanClub = p.season_stats?.assists || 0;
          spell.avgRatingAtLoanClub = playerAvgRating(p);
          spell.returnedSeason = season;
        }
        const logEntry = options?.seasonLoansLog?.find((ls) => ls.id === spell?.id);
        if (logEntry) {
          logEntry.status = 'RECALLED';
          logEntry.appsAtLoanClub = apps;
          logEntry.goalsAtLoanClub = p.season_stats?.goals || 0;
          logEntry.assistsAtLoanClub = p.season_stats?.assists || 0;
          logEntry.avgRatingAtLoanClub = playerAvgRating(p);
        }

        options?.touchedClubsOut?.add(loanClub);
        options?.touchedClubsOut?.add(parentFound.club);
        recalled++;
        options?.onRecalled?.({
          record:
            spell || {
              id: `recall_${season}_${p.id || p.name}`,
              season,
              window: li.window,
              playerId: p.id || p.name,
              playerName: p.name,
              position: p.position,
              ovr: p.overall,
              potential: p.potential ?? p.overall,
              age: p.age,
              from: li.parentClub,
              from_lg: parentFound.lg,
              to: loanCname,
              to_lg: loanLg,
              wageSplitPct: li.wageSplitPct,
              loanFeeM: li.loanFeeM,
              optionToBuyM: li.optionToBuyM,
              status: 'RECALLED',
            },
          player: p,
          parentClub: li.parentClub,
          parentLg: parentFound.lg,
          loanClub: loanCname,
          loanLg,
          reason,
        });
      }
      void toRecall;
    }
  }

  return recalled;
}

export function resolveEndOfSeasonLoans(
  db: Record<string, LeagueEntry>,
  season: number,
  rng: RNG,
  options?: {
    seasonLoansLog?: LoanAgreementRecord[];
    onResolved?: (ev: LoanResolvedEvent) => void;
  }
): number {
  let count = 0;
  const activeMovements: Array<{
    p: Player;
    loanClub: Club;
    loanCname: string;
    loanLg: string;
  }> = [];

  for (const [lgCode, lgInfo] of Object.entries(db)) {
    for (const [cname, club] of Object.entries(lgInfo.clubs)) {
      for (const p of club.players || []) {
        if (p.loan_info?.active) {
          activeMovements.push({ p, loanClub: club, loanCname: cname, loanLg: lgCode });
        }
      }
    }
  }

  for (const { p, loanClub, loanCname, loanLg } of activeMovements) {
    const li = p.loan_info;
    if (!li) continue;
    const parentFound = findClubInDb(db, li.parentClub, li.parentLeague);

    const s: SeasonStats | undefined = p.season_stats;
    const apps = s?.apps || 0;
    const goals = s?.goals || 0;
    const assists = s?.assists || 0;
    const avgR = playerAvgRating(p);
    const spell = (p.career_stats?.loan_spells || [])
      .slice()
      .reverse()
      .find((ls) => ls.season === season && ls.status === 'ACTIVE');
    const ovrDelta = spell ? p.overall - spell.ovr : 0;

    // Optional permanent purchase if optionToBuyM exists & player excelled & loan club can afford
    const bFin = loanClub.finances;
    const optionPrice = li.optionToBuyM ?? 0;
    const canExerciseOption =
      Boolean(li.optionToBuyM && optionPrice > 0) &&
      apps >= 12 &&
      avgR >= 6.9 &&
      loanClub.players.length <= MAX_LOAN_IN_SQUAD &&
      (!bFin || (bFin.transfer_budget >= optionPrice && bFin.balance - optionPrice >= 1.5)) &&
      rng.random() < (avgR >= 7.25 ? 0.55 : 0.28);

    if (canExerciseOption && parentFound) {
      const bTier = getLeagueTier(loanLg, db[loanLg]);
      const pTier = parentFound.tier;
      const bWealth = getLeagueWealthTier(loanLg, db[loanLg]);
      const agreedWage = calculateWeeklyWage(
        p.overall,
        p.squad_role || 'Squad',
        p.age,
        loanClub.reputation,
        bWealth
      );
      p.weekly_wage = agreedWage;
      p.contract_years_remaining = rng.randint(3, 5);
      p.loan_info = null;
      recalculatePlayerMarketValue(p);
      p.release_clause = calculateReleaseClause(
        p.market_value,
        p.squad_role || 'Squad',
        p.overall,
        season + p.overall
      );
      if (bFin) {
        bFin.balance = Math.round((bFin.balance - optionPrice) * 100) / 100;
        bFin.transfer_budget = Math.round(Math.max(0, bFin.transfer_budget - optionPrice) * 100) / 100;
        bFin.season_expenses.transfer_fees =
          Math.round((bFin.season_expenses.transfer_fees + optionPrice) * 100) / 100;
        bFin.weekly_wage_bill = calculateSquadWageBill(loanClub.players, bFin.league_wealth_tier);
      }
      if (parentFound.club.finances) {
        parentFound.club.finances.balance =
          Math.round((parentFound.club.finances.balance + optionPrice) * 100) / 100;
        parentFound.club.finances.transfer_budget =
          Math.round((parentFound.club.finances.transfer_budget + optionPrice * 0.55) * 100) / 100;
        parentFound.club.finances.season_revenue.player_sales =
          Math.round((parentFound.club.finances.season_revenue.player_sales + optionPrice) * 100) / 100;
      }

      p.career_stats = p.career_stats || blankCareerStats();
      p.career_stats.transfers = p.career_stats.transfers || [];
      p.career_stats.transfers.push({
        season,
        window: 'Loan Option',
        kind: 'ambition',
        from: li.parentClub,
        from_lg: parentFound.lg,
        from_tier: pTier,
        to: loanCname,
        to_lg: loanLg,
        to_tier: bTier,
        fee_paid: optionPrice,
        wage_agreed: agreedWage,
        is_free_agent: false,
        prev_goals: goals,
        prev_assists: assists,
        prev_rating: avgR,
        age_at_transfer: p.age,
        overall_at_transfer: p.overall,
        market_value_at_transfer: p.market_value,
        bdor_wins_at_transfer: p.career_stats.ballon_dor_wins || 0,
        career_goals_at_transfer: p.career_stats.goals || 0,
        career_apps_at_transfer: p.career_stats.apps || 0,
      });

      if (spell) {
        spell.status = 'OPTION_EXERCISED';
        spell.appsAtLoanClub = apps;
        spell.goalsAtLoanClub = goals;
        spell.assistsAtLoanClub = assists;
        spell.avgRatingAtLoanClub = avgR;
        spell.ovrDelta = ovrDelta;
        spell.returnedSeason = season;
      }
      const logEntry = options?.seasonLoansLog?.find((ls) => ls.id === spell?.id);
      if (logEntry) {
        logEntry.status = 'OPTION_EXERCISED';
        logEntry.appsAtLoanClub = apps;
        logEntry.goalsAtLoanClub = goals;
        logEntry.assistsAtLoanClub = assists;
        logEntry.avgRatingAtLoanClub = avgR;
        logEntry.ovrDelta = ovrDelta;
      }
      options?.onResolved?.({
        record: spell || ({} as LoanAgreementRecord),
        player: p,
        outcome: 'OPTION_EXERCISED',
        parentClub: li.parentClub,
        loanClub: loanCname,
        feePaidM: optionPrice,
      });
      count++;
      continue;
    }

    // Standard loan expiry return to parent club
    if (parentFound) {
      const idx = loanClub.players.indexOf(p);
      if (idx !== -1) loanClub.players.splice(idx, 1);
      parentFound.club.players.push(p);

      p.weekly_wage = li.originalWeeklyWage;
      if ((p.contract_years_remaining ?? 0) <= 0) {
        // Parent club protects returning youth asset with a renewal if viable
        const pWealth = getLeagueWealthTier(parentFound.lg, db[parentFound.lg]);
        const marketW = calculateWeeklyWage(
          p.overall,
          p.squad_role || 'Squad',
          p.age,
          parentFound.club.reputation,
          pWealth
        );
        if (p.age <= 24 || p.overall >= 72) {
          p.contract_years_remaining = rng.randint(2, 4);
          p.weekly_wage = marketW;
        }
      }
      p.loan_info = null;
      recalculatePlayerMarketValue(p);

      if (loanClub.finances) {
        loanClub.finances.weekly_wage_bill = calculateSquadWageBill(
          loanClub.players,
          loanClub.finances.league_wealth_tier
        );
      }
      if (parentFound.club.finances) {
        parentFound.club.finances.weekly_wage_bill = calculateSquadWageBill(
          parentFound.club.players,
          parentFound.club.finances.league_wealth_tier
        );
      }
    } else {
      // Fallback: clear orphaned loan_info cleanly
      p.weekly_wage = li.originalWeeklyWage;
      p.loan_info = null;
    }

    if (spell) {
      spell.status = 'RETURNED';
      spell.appsAtLoanClub = apps;
      spell.goalsAtLoanClub = goals;
      spell.assistsAtLoanClub = assists;
      spell.avgRatingAtLoanClub = avgR;
      spell.ovrDelta = ovrDelta;
      spell.returnedSeason = season;
    }
    const logEntry = options?.seasonLoansLog?.find((ls) => ls.id === spell?.id);
    if (logEntry) {
      logEntry.status = 'RETURNED';
      logEntry.appsAtLoanClub = apps;
      logEntry.goalsAtLoanClub = goals;
      logEntry.assistsAtLoanClub = assists;
      logEntry.avgRatingAtLoanClub = avgR;
      logEntry.ovrDelta = ovrDelta;
    }

    if (spell) {
      options?.onResolved?.({
        record: spell,
        player: p,
        outcome: 'RETURNED',
        parentClub: li.parentClub,
        loanClub: loanCname,
      });
    }
    count++;
  }

  return count;
}

export function buildLoanNewsEvent(ev: LoanExecutedEvent, season: number, week: number): WeeklyNewsEvent {
  return {
    id: `loan_${season}_${week}_${ev.player.id || ev.player.name}`,
    week,
    season,
    category: 'loan',
    importance: ev.player.overall >= 78 || (ev.player.potential ?? 0) >= 85 ? 'major' : 'standard',
    title: `Loan Deal: ${ev.player.name} joins ${ev.toClub}`,
    detail: `${ev.player.position} (${ev.player.overall} OVR, ${ev.player.age}yo · ${ev.player.potential ?? ev.player.overall} POT) loaned from ${ev.fromClub} (${ev.fromLg}) to ${ev.toClub} (${ev.toLg}) · ${ev.reason}${
      ev.optionToBuyM ? ` · $${ev.optionToBuyM.toFixed(1)}M buy option` : ''
    }.`,
    entityType: 'player',
    entityName: ev.player.name,
    secondaryClub: ev.toClub,
  };
}
