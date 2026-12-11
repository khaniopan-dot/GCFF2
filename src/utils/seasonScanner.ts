import { getLeagueTier } from '../engine/constants';
import { playerAvgRating } from '../engine/generator';
import { getFifaRankingRows } from '../engine/international';
import type {
  ChampionsKnockoutMatch,
  MatchResult,
  SeasonBundle,
} from '../types/gcff';

function isFullMatch(m: unknown): m is MatchResult {
  return Boolean(m && typeof m === 'object' && 'ev' in m && 'pos' in m && 'xg' in m);
}

function knockoutToScanMatch(km: ChampionsKnockoutMatch): MatchResult | null {
  if (!km.ev || !km.xg) return null;
  const [hg, ag] = km.score.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
  return {
    h: km.home,
    a: km.away,
    sc: km.score,
    hg,
    ag,
    pos: km.pos ?? [50, 50],
    shots: km.shots ?? [0, 0],
    sot: km.sot ?? [0, 0],
    xg: km.xg,
    ev: km.ev,
    motm: km.motm ?? null,
    ratings: km.ratings ?? {},
    et: km.et,
    pens: km.pens ?? undefined,
    winner: km.winner,
  };
}

export function scanSeasonFilesForTalk(
  bundle: SeasonBundle,
  prevBundle: SeasonBundle | null
): Record<string, unknown> {
  const { state, matchesDb, digest, yearbookText } = bundle;
  const year = state.meta.year;
  const prevYear = year - 1;

  // 1. Club Lookup & Multi-Year Club History Swings (state.club_histories + prevBundle + preSeasonPredictions)
  const clubMeta: Record<string, { league: string; tier: 1 | 2; rep: number; style: string; titles: number; tier2Titles: number; chTitles: number; cwcTitles: number }> = {};
  for (const [lg, ldata] of Object.entries(state.players || {})) {
    const tier = getLeagueTier(lg, ldata);
    for (const [cname, c] of Object.entries(ldata.clubs || {})) {
      clubMeta[cname] = {
        league: lg,
        tier,
        rep: c.reputation,
        style: c.playing_style,
        titles: c.trophies?.league_titles || 0,
        tier2Titles: c.trophies?.tier2_titles || 0,
        chTitles: c.trophies?.champions_cup_titles || 0,
        cwcTitles: c.trophies?.cwc_titles || 0,
      };
    }
  }

  const standingsSummary: Array<{
    league: string;
    leagueName: string;
    tier: 1 | 2;
    champion: string;
    championPts: number;
    runnerUp: string;
    runnerUpPts: number;
    titleGapPts: number;
    lastPlace: string;
    lastPlacePts: number;
  }> = [];

  const clubSwings: Array<{
    club: string;
    league: string;
    prevPos: number;
    currPos: number;
    delta: number;
    currPts: number;
    predictedPos?: number;
    reputation?: number;
    isChampion: boolean;
  }> = [];

  const predictionShocks: Array<{
    club: string;
    league: string;
    predicted: number;
    actual: number;
    delta: number;
    pts: number;
  }> = [];

  const droughtOrDynastyNotes: Array<{
    club: string;
    league: string;
    note: string;
  }> = [];

  for (const [lg, sData] of Object.entries(digest.standings || {})) {
    const tbl = sData.table || [];
    if (tbl.length > 0 && tbl[0].P > 0) {
      const champ = tbl[0];
      const runner = tbl[1];
      const bottom = tbl[tbl.length - 1];
      standingsSummary.push({
        league: lg,
        leagueName: sData.name,
        tier: sData.tier ?? getLeagueTier(lg, state.players?.[lg]),
        champion: champ.club,
        championPts: champ.Pts,
        runnerUp: runner?.club || '',
        runnerUpPts: runner?.Pts || 0,
        titleGapPts: champ.Pts - (runner?.Pts || 0),
        lastPlace: bottom.club,
        lastPlacePts: bottom.Pts,
      });

      // Check history streak or first title
      const champHistory = (state.history || []).filter((h) => h.league_champions?.[lg] === champ.club);
      const prevChamp = state.history?.find((h) => h.year === prevYear)?.league_champions?.[lg];
      const meta = clubMeta[champ.club];
      const isT2League = (sData.tier ?? getLeagueTier(lg, state.players?.[lg])) === 2;
      const relevantTitles = isT2League ? meta?.tier2Titles : meta?.titles;
      if (meta && relevantTitles === 1) {
        droughtOrDynastyNotes.push({
          club: champ.club,
          league: lg,
          note: `Won their first ever ${lg} league title`,
        });
      } else if (prevChamp === champ.club) {
        let streak = 0;
        for (let i = (state.history || []).length - 1; i >= 0; i--) {
          if (state.history[i].league_champions?.[lg] === champ.club) streak++;
          else break;
        }
        if (streak >= 2) {
          droughtOrDynastyNotes.push({
            club: champ.club,
            league: lg,
            note: `Back-to-back ${lg} dynasty (${streak} consecutive titles)`,
          });
        }
      } else if (champHistory.length >= 2) {
        const prevWin = champHistory
          .map((h) => h.year)
          .filter((y) => y < year)
          .sort((a, b) => b - a)[0];
        if (prevWin && year - prevWin >= 4) {
          droughtOrDynastyNotes.push({
            club: champ.club,
            league: lg,
            note: `Ended a ${year - prevWin}-year ${lg} title drought (last won in ${prevWin})`,
          });
        }
      }

      // Check unbeaten / near-unbeaten league season
      for (const row of tbl) {
        if (row.L === 0 && row.P > 0) {
          droughtOrDynastyNotes.push({
            club: row.club,
            league: lg,
            note: `Invincible ${lg} season: 0 losses in ${row.P} matches (${row.W}W-${row.D}D, ${row.Pts} pts)`,
          });
        } else if (row.L <= 1 && row.P >= 25) {
          droughtOrDynastyNotes.push({
            club: row.club,
            league: lg,
            note: `Finished ${row.pos}${row.pos === 1 ? 'st' : row.pos === 2 ? 'nd' : 'th'} with only ${row.L} loss in ${row.P} games`,
          });
        }
      }
    }

    for (const row of tbl) {
      if (row.P === 0) continue;
      const pred = digest.preSeasonPredictions?.[lg]?.[row.club];
      if (pred !== undefined) {
        const predDelta = pred - row.pos;
        if (Math.abs(predDelta) >= 6 || (pred >= 8 && row.pos === 1) || (pred <= 2 && row.pos >= 8)) {
          predictionShocks.push({
            club: row.club,
            league: lg,
            predicted: pred,
            actual: row.pos,
            delta: predDelta,
            pts: row.Pts,
          });
        }
      }

      // Position swing from club_histories or prevBundle
      let prevPos = state.club_histories?.[lg]?.[row.club]?.[String(prevYear)];
      if (prevPos === undefined && prevBundle) {
        const prevRow = prevBundle.digest.standings?.[lg]?.table?.find((r) => r.club === row.club);
        if (prevRow && prevRow.P > 0) prevPos = prevRow.pos;
      }
      if (prevPos !== undefined) {
        const delta = prevPos - row.pos;
        clubSwings.push({
          club: row.club,
          league: lg,
          prevPos,
          currPos: row.pos,
          delta,
          currPts: row.Pts,
          predictedPos: pred,
          reputation: clubMeta[row.club]?.rep,
          isChampion: row.pos === 1,
        });
      }
    }
  }

  const biggestClimbers = [...clubSwings].sort((a, b) => b.delta - a.delta).slice(0, 6);
  const biggestCollapses = [...clubSwings].sort((a, b) => a.delta - b.delta).slice(0, 6);
  predictionShocks.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  // 2. Retirements & Legend Farewells (retired_players from this year + notable career stats)
  const retiredThisYear = (state.retired_players || [])
    .filter((r) => r.retired_year === year)
    .map((r) => ({
      name: r.name,
      age: r.age_at_retirement,
      position: r.position,
      club_at_retirement: r.club_at_retirement,
      league_at_retirement: r.league_at_retirement,
      overall_at_retirement: r.overall_at_retirement,
      apps: r.career_stats?.apps || 0,
      goals: r.career_stats?.goals || 0,
      assists: r.career_stats?.assists || 0,
      motm: r.career_stats?.motm || 0,
      ballon_dor_wins: r.career_stats?.ballon_dor_wins || 0,
      champions_cup_wins: r.career_stats?.champions_cup_wins || 0,
      retirement_reason: r.retirement_reason,
      retirement_detail: r.retirement_detail,
    }))
    .sort((a, b) => {
      const aScore = a.ballon_dor_wins * 50 + a.overall_at_retirement + a.champions_cup_wins * 8 + a.goals * 0.05;
      const bScore = b.ballon_dor_wins * 50 + b.overall_at_retirement + b.champions_cup_wins * 8 + b.goals * 0.05;
      return bScore - aScore;
    });

  // 3. Player Outliers across ALL ~2,000 active players
  const xgOverperformers: Array<{ name: string; club: string; league: string; pos: string; goals: number; xg: number; diff: number; apps: number }> = [];
  const xgUnderperformers: Array<{ name: string; club: string; league: string; pos: string; goals: number; xg: number; diff: number; apps: number }> = [];
  const teenageBreakouts: Array<{ name: string; club: string; league: string; age: number; pos: string; role: string; ovr: number; ovrJump?: number; goals: number; assists: number; avgRating: number }> = [];
  const disciplineChaos: Array<{ name: string; club: string; pos: string; yellows: number; reds: number; apps: number }> = [];
  const transferStories: Array<{ name: string; from: string; to: string; newClubPos?: number; oldClubPos?: number; role: string; ovr: number; goals: number; assists: number; avgRating: number }> = [];

  const prevPlayerOvr: Record<string, number> = {};
  if (prevBundle) {
    for (const lgObj of Object.values(prevBundle.state.players || {})) {
      for (const c of Object.values(lgObj.clubs || {})) {
        for (const p of c.players || []) {
          prevPlayerOvr[p.name] = p.overall;
        }
      }
    }
  }

  for (const [lg, ldata] of Object.entries(state.players || {})) {
    for (const [cname, c] of Object.entries(ldata.clubs || {})) {
      const clubStanding = digest.standings?.[lg]?.table?.find((r) => r.club === cname);
      for (const p of c.players || []) {
        const s = p.season_stats;
        if (!s || s.apps === 0) continue;

        const xgDiff = Math.round(((s.goals || 0) - (s.xg || 0)) * 10) / 10;
        if (xgDiff >= 4.5 && s.goals >= 10) {
          xgOverperformers.push({
            name: p.name,
            club: cname,
            league: lg,
            pos: p.position,
            goals: s.goals,
            xg: Math.round((s.xg || 0) * 10) / 10,
            diff: xgDiff,
            apps: s.apps,
          });
        } else if (xgDiff <= -4.0 && s.xg >= 8) {
          xgUnderperformers.push({
            name: p.name,
            club: cname,
            league: lg,
            pos: p.position,
            goals: s.goals,
            xg: Math.round((s.xg || 0) * 10) / 10,
            diff: xgDiff,
            apps: s.apps,
          });
        }

        if (p.age <= 20 && (s.goals + s.assists >= 12 || playerAvgRating(p) >= 7.2 || (prevPlayerOvr[p.name] && p.overall - prevPlayerOvr[p.name] >= 3))) {
          teenageBreakouts.push({
            name: p.name,
            club: cname,
            league: lg,
            age: p.age,
            pos: p.position,
            role: p.squad_role,
            ovr: p.overall,
            ovrJump: prevPlayerOvr[p.name] ? p.overall - prevPlayerOvr[p.name] : undefined,
            goals: s.goals,
            assists: s.assists,
            avgRating: playerAvgRating(p),
          });
        }

        if ((s.red_cards || 0) >= 2 || (s.yellow_cards || 0) >= 10) {
          disciplineChaos.push({
            name: p.name,
            club: cname,
            pos: p.position,
            yellows: s.yellow_cards || 0,
            reds: s.red_cards || 0,
            apps: s.apps,
          });
        }

        const recentTr = (p.career_stats?.transfers || []).find((tr) => tr.season === year);
        if (recentTr && p.overall >= 76) {
          let oldClubPos: number | undefined;
          for (const st of Object.values(digest.standings || {})) {
            const found = st.table.find((r) => r.club === recentTr.from);
            if (found) oldClubPos = found.pos;
          }
          transferStories.push({
            name: p.name,
            from: recentTr.from,
            to: recentTr.to,
            newClubPos: clubStanding?.pos,
            oldClubPos,
            role: p.squad_role,
            ovr: p.overall,
            goals: s.goals,
            assists: s.assists,
            avgRating: playerAvgRating(p),
          });
        }
      }
    }
  }

  xgOverperformers.sort((a, b) => b.diff - a.diff);
  xgUnderperformers.sort((a, b) => a.diff - b.diff);
  teenageBreakouts.sort((a, b) => b.goals + b.assists - (a.goals + a.assists));
  disciplineChaos.sort((a, b) => b.reds * 3 + b.yellows - (a.reds * 3 + a.yellows));
  transferStories.sort((a, b) => b.ovr + b.goals - (a.ovr + a.goals));

  // 4. Crazy Matches & Statistical Robberies across matchesDb (leagues + Champions Cup + CWC)
  const xgRobberies: Array<{ stage: string; home: string; away: string; score: string; xg: string; shots: string; winner: string; motm?: string | null }> = [];
  const wildThrillers: Array<{ stage: string; home: string; away: string; score: string; totalGoals: number; margin: number; xg?: string; comebacks?: string; motm?: string | null }> = [];
  const leagueUpsets: Array<{ league: string; underdog: string; underdogPos: number; favorite: string; favoritePos: number; score: string; xg: string }> = [];

  const scanMatch = (stage: string, m: MatchResult, lgCode?: string) => {
    const totalGoals = m.hg + m.ag;
    const margin = Math.abs(m.hg - m.ag);

    // Check comeback from 2+ goals down in event log
    let comebackNote: string | undefined;
    if (m.ev && m.ev.length > 0) {
      let rh = 0;
      let ra = 0;
      let hTrailedBy = 0;
      let aTrailedBy = 0;
      for (const ev of m.ev) {
        if (ev[1] === 'G') {
          if (ev[2] === 'H') rh++;
          else ra++;
          if (ra - rh > hTrailedBy) hTrailedBy = ra - rh;
          if (rh - ra > aTrailedBy) aTrailedBy = rh - ra;
        }
      }
      if (m.hg > m.ag && hTrailedBy >= 2) comebackNote = `${m.h} trailed by ${hTrailedBy} goals and came back to win`;
      else if (m.ag > m.hg && aTrailedBy >= 2) comebackNote = `${m.a} trailed by ${aTrailedBy} goals and came back to win`;
    }

    if (totalGoals >= 7 || margin >= 5 || comebackNote) {
      wildThrillers.push({
        stage,
        home: m.h,
        away: m.a,
        score: m.sc,
        totalGoals,
        margin,
        xg: m.xg ? `${m.xg[0].toFixed(2)} - ${m.xg[1].toFixed(2)}` : undefined,
        comebacks: comebackNote,
        motm: m.motm,
      });
    }

    if (m.xg && (m.xg[0] > 0 || m.xg[1] > 0)) {
      const xgDiff = m.xg[0] - m.xg[1]; // positive = home dominated xG
      if (m.ag > m.hg && xgDiff >= 1.5) {
        xgRobberies.push({
          stage,
          home: m.h,
          away: m.a,
          score: m.sc,
          xg: `${m.xg[0].toFixed(2)} - ${m.xg[1].toFixed(2)}`,
          shots: m.shots ? `${m.shots[0]} - ${m.shots[1]}` : '',
          winner: m.a,
          motm: m.motm,
        });
      } else if (m.hg > m.ag && -xgDiff >= 1.5) {
        xgRobberies.push({
          stage,
          home: m.h,
          away: m.a,
          score: m.sc,
          xg: `${m.xg[0].toFixed(2)} - ${m.xg[1].toFixed(2)}`,
          shots: m.shots ? `${m.shots[0]} - ${m.shots[1]}` : '',
          winner: m.h,
          motm: m.motm,
        });
      }
    }

    if (lgCode) {
      const tbl = digest.standings?.[lgCode]?.table || [];
      const hPos = tbl.find((r) => r.club === m.h)?.pos;
      const aPos = tbl.find((r) => r.club === m.a)?.pos;
      if (hPos && aPos) {
        if (m.hg > m.ag && hPos >= 12 && aPos <= 2) {
          leagueUpsets.push({
            league: lgCode,
            underdog: m.h,
            underdogPos: hPos,
            favorite: m.a,
            favoritePos: aPos,
            score: m.sc,
            xg: `${m.xg[0].toFixed(2)} - ${m.xg[1].toFixed(2)}`,
          });
        } else if (m.ag > m.hg && aPos >= 12 && hPos <= 2) {
          leagueUpsets.push({
            league: lgCode,
            underdog: m.a,
            underdogPos: aPos,
            favorite: m.h,
            favoritePos: hPos,
            score: m.sc,
            xg: `${m.xg[0].toFixed(2)} - ${m.xg[1].toFixed(2)}`,
          });
        }
      }
    }
  };

  if (matchesDb) {
    for (const [lg, lgObj] of Object.entries(matchesDb.leagues || {})) {
      (lgObj.weeks || []).forEach((week, idx) => {
        for (const m of week) {
          if (isFullMatch(m)) scanMatch(`${lg} MW${idx + 1}`, m, lg);
        }
      });
    }
    if (matchesDb.champions_cup) {
      for (const [letter, groupMatches] of Object.entries(matchesDb.champions_cup.group_results || {})) {
        for (const m of groupMatches) {
          if (isFullMatch(m)) scanMatch(`Champions Cup Group ${letter}`, m);
        }
      }
      matchesDb.champions_cup.semis?.forEach((km, idx) => {
        if (km.ev && km.xg) {
          const [hg, ag] = km.score.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
          scanMatch(`Champions Cup SF${idx + 1}`, {
            h: km.home,
            a: km.away,
            sc: km.score,
            hg,
            ag,
            pos: km.pos ?? [50, 50],
            shots: km.shots ?? [0, 0],
            sot: km.sot ?? [0, 0],
            xg: km.xg,
            ev: km.ev,
            motm: km.motm ?? null,
            ratings: km.ratings ?? {},
            pens: km.pens ?? undefined,
            winner: km.winner,
          });
        }
      });
      const finalKm = matchesDb.champions_cup.final;
      if (finalKm?.ev && finalKm?.xg) {
        const [hg, ag] = finalKm.score.split('-').map((v) => Number.parseInt(v || '0', 10) || 0);
        scanMatch('Champions Cup FINAL', {
          h: finalKm.home,
          a: finalKm.away,
          sc: finalKm.score,
          hg,
          ag,
          pos: finalKm.pos ?? [50, 50],
          shots: finalKm.shots ?? [0, 0],
          sot: finalKm.sot ?? [0, 0],
          xg: finalKm.xg,
          ev: finalKm.ev,
          motm: finalKm.motm ?? null,
          ratings: finalKm.ratings ?? {},
          pens: finalKm.pens ?? undefined,
          winner: finalKm.winner,
        });
      }
    }
    if (matchesDb.second_champions_cup) {
      for (const [letter, groupMatches] of Object.entries(matchesDb.second_champions_cup.group_results || {})) {
        for (const m of groupMatches) {
          if (isFullMatch(m)) scanMatch(`Second Champions Cup Group ${letter}`, m);
        }
      }
      matchesDb.second_champions_cup.semis?.forEach((km, idx) => {
        const parsed = knockoutToScanMatch(km);
        if (parsed) scanMatch(`Second Champions Cup SF${idx + 1}`, parsed);
      });
      if (matchesDb.second_champions_cup.final) {
        const parsedFinal = knockoutToScanMatch(matchesDb.second_champions_cup.final);
        if (parsedFinal) scanMatch('Second Champions Cup FINAL', parsedFinal);
      }
    }
    if (matchesDb.cup) {
      for (const [letter, weeks] of Object.entries(matchesDb.cup.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) {
            if (isFullMatch(m)) scanMatch(`CWC Group ${letter} W${wIdx + 1}`, m);
          }
        });
      }
      for (const [r, kms] of Object.entries(matchesDb.cup.knockout || {})) {
        for (const km of kms) {
          const parsed = knockoutToScanMatch(km);
          if (parsed) scanMatch(`CWC ${r}`, parsed);
        }
      }
    }
    if (matchesDb.world_cup) {
      const wc = matchesDb.world_cup;
      for (const [letter, weeks] of Object.entries(wc.group_results || {})) {
        weeks.forEach((wk, wIdx) => {
          for (const m of wk) {
            if (isFullMatch(m)) scanMatch(`World Cup Group ${letter} MD${wIdx + 1}`, m);
          }
        });
      }
      for (const r of ['R16', 'QF', 'SF', 'THIRD_PLACE', 'FINAL'] as const) {
        for (const km of wc.knockout[r] || []) {
          const parsed = knockoutToScanMatch(km);
          if (parsed) scanMatch(`World Cup ${r}`, parsed);
        }
      }
    }
    if (matchesDb.nations_league) {
      const nl = matchesDb.nations_league;
      for (const [grp, data] of Object.entries(nl.leagueA || {})) {
        for (const m of data.matches || []) {
          if (isFullMatch(m)) scanMatch(`Nations League A ${grp}`, m);
        }
      }
      for (const [grp, data] of Object.entries(nl.leagueB || {})) {
        for (const m of data.matches || []) {
          if (isFullMatch(m)) scanMatch(`Nations League B ${grp}`, m);
        }
      }
      if (nl.finalFour) {
        nl.finalFour.semis.forEach((km, idx) => {
          const parsed = knockoutToScanMatch(km);
          if (parsed) scanMatch(`Nations League SF${idx + 1}`, parsed);
        });
        if (nl.finalFour.third_place) {
          const parsed = knockoutToScanMatch(nl.finalFour.third_place);
          if (parsed) scanMatch('Nations League 3rd Place', parsed);
        }
        const parsedFinal = knockoutToScanMatch(nl.finalFour.final);
        if (parsedFinal) scanMatch('Nations League FINAL', parsedFinal);
      }
    }
    if (matchesDb.allover_league) {
      const al = matchesDb.allover_league;
      for (const [grp, data] of Object.entries(al.groups || {})) {
        for (const m of data.matches || []) {
          if (isFullMatch(m)) scanMatch(`Allover World League Group ${grp}`, m);
        }
      }
      if (al.knockout) {
        for (const r of ['QF', 'SF', 'FINAL'] as const) {
          for (const km of al.knockout[r] || []) {
            const parsed = knockoutToScanMatch(km);
            if (parsed) scanMatch(`Allover World League ${r}`, parsed);
          }
        }
      }
    }
    if (matchesDb.domestic_cups) {
      for (const dCup of Object.values(matchesDb.domestic_cups)) {
        const label = dCup.shortName || dCup.name;
        for (const [roundName, kms] of Object.entries(dCup.rounds || {})) {
          for (const km of kms) {
            const parsed = knockoutToScanMatch(km);
            if (parsed) scanMatch(`${label} · ${roundName}`, parsed);
          }
        }
      }
    }
  }

  xgRobberies.sort((a, b) => {
    const parseGap = (s: string) => {
      const [x, y] = s.split(' - ').map(Number);
      return Math.abs((x || 0) - (y || 0));
    };
    return parseGap(b.xg) - parseGap(a.xg);
  });
  wildThrillers.sort((a, b) => (b.comebacks ? 5 : 0) + b.totalGoals + b.margin - ((a.comebacks ? 5 : 0) + a.totalGoals + a.margin));

  // 5. Champions Cup & CWC Knockout Narrative + Ballon d'Or Comparison vs Previous Season
  const championsCupSummary = matchesDb?.champions_cup
    ? {
        champion: matchesDb.champions_cup.champion,
        championRep: clubMeta[matchesDb.champions_cup.champion]?.rep,
        runnerUp: matchesDb.champions_cup.runner_up,
        finalScore: matchesDb.champions_cup.final.score,
        finalPens: matchesDb.champions_cup.final.pens,
        finalMotm: matchesDb.champions_cup.final.motm,
        semis: matchesDb.champions_cup.semis.map((s) => ({
          match: `${s.home} ${s.score} ${s.away}`,
          winner: s.winner,
          pens: s.pens,
          motm: s.motm,
        })),
        awards: digest.championsAwards,
      }
    : null;

  const secondChampionsCupSummary = matchesDb?.second_champions_cup
    ? {
        champion: matchesDb.second_champions_cup.champion,
        championRep: clubMeta[matchesDb.second_champions_cup.champion]?.rep,
        runnerUp: matchesDb.second_champions_cup.runner_up,
        finalScore: matchesDb.second_champions_cup.final.score,
        finalPens: matchesDb.second_champions_cup.final.pens,
        finalMotm: matchesDb.second_champions_cup.final.motm,
        semis: matchesDb.second_champions_cup.semis.map((s) => ({
          match: `${s.home} ${s.score} ${s.away}`,
          winner: s.winner,
          pens: s.pens,
          motm: s.motm,
        })),
        awards: digest.secondChampionsAwards ?? null,
      }
    : null;

  const cwcKnockoutUpsets: Array<{ round: string; match: string; winner: string; winnerRep?: number; loserRep?: number; pens?: { H: number; A: number } | null; motm?: string | null }> = [];
  if (matchesDb?.cup) {
    for (const r of ['R64', 'R32', 'R16', 'QF', 'SF', 'FINAL']) {
      const roundMatches: ChampionsKnockoutMatch[] = matchesDb.cup.knockout?.[r] ?? [];
      for (const ko of roundMatches) {
        const loser = ko.winner === ko.home ? ko.away : ko.home;
        const wRep = ko.winner ? clubMeta[ko.winner]?.rep : undefined;
        const lRep = clubMeta[loser]?.rep;
        if (r === 'SF' || r === 'FINAL' || ko.pens || (wRep && lRep && lRep - wRep >= 0.8)) {
          cwcKnockoutUpsets.push({
            round: r,
            match: `${ko.home} ${ko.score} ${ko.away}`,
            winner: ko.winner || '',
            winnerRep: wRep,
            loserRep: lRep,
            pens: ko.pens,
            motm: ko.motm,
          });
        }
      }
    }
  }

  const prevBdorWinner =
    prevBundle?.digest.ballonDor?.top_10?.[0] ||
    (state.history?.find((h) => h.year === prevYear)?.ballon_dor
      ? { name: state.history.find((h) => h.year === prevYear)!.ballon_dor! }
      : null);

  const bdorTop5 = (digest.ballonDor?.top_10 || []).slice(0, 5);
  const bdorMargin = bdorTop5.length >= 2 ? bdorTop5[0].votes - bdorTop5[1].votes : null;

  const fifaRankingsTop10 = (digest.fifaRankings?.length ? digest.fifaRankings : getFifaRankingRows(state)).slice(0, 10);

  return {
    seasonYear: year,
    isCupYear: digest.isCupYear,
    isWorldCupYear: digest.isWorldCupYear ?? year % 4 === 2,
    leagueStandingsSummary: standingsSummary,
    biggestYearOverYearClimbers: biggestClimbers.filter((c) => c.delta >= 4),
    biggestYearOverYearCollapses: biggestCollapses.filter((c) => c.delta <= -4),
    preSeasonPredictionShocks: predictionShocks.slice(0, 8),
    droughtsAndDynasties: droughtOrDynastyNotes.slice(0, 8),
    retirementsThisYear: retiredThisYear.slice(0, 10),
    earlyInternationalRetirements: (digest.internationalRetirements || []).slice(0, 10),
    ballonDor: {
      top5: bdorTop5,
      winningMarginVotes: bdorMargin,
      previousYearWinner: prevBdorWinner?.name || null,
    },
    globalGoldenBoot: digest.globalBoot,
    topScorers: digest.topScorers.slice(0, 8),
    managerOfSeason: digest.managerOfSeason,
    championsCup: championsCupSummary,
    secondChampionsCup: secondChampionsCupSummary,
    promotionsRelegations: digest.promotionsRelegations || null,
    cwcChampion: matchesDb?.cup?.champion || null,
    cwcChampionRep: matchesDb?.cup?.champion ? clubMeta[matchesDb.cup.champion]?.rep : undefined,
    cwcNotableKnockouts: cwcKnockoutUpsets.slice(0, 10),
    cwcAwards: digest.cupAwards,
    worldCup: matchesDb?.world_cup
      ? {
          champion: matchesDb.world_cup.champion,
          runnerUp: matchesDb.world_cup.runner_up,
          thirdPlace: matchesDb.world_cup.third_place,
          finalScore: matchesDb.world_cup.knockout.FINAL?.[0]?.score,
          finalPens: matchesDb.world_cup.knockout.FINAL?.[0]?.pens,
          awards: matchesDb.world_cup.awards,
        }
      : digest.worldCupSummary || null,
    nationsLeague: matchesDb?.nations_league
      ? {
          cycleId: matchesDb.nations_league.cycleId,
          phase: matchesDb.nations_league.phase,
          champion: matchesDb.nations_league.champion ?? null,
          runnerUp: matchesDb.nations_league.runner_up ?? null,
          promoted: matchesDb.nations_league.promoted,
          relegated: matchesDb.nations_league.relegated,
          awards: matchesDb.nations_league.awards ?? null,
        }
      : digest.nationsLeagueSummary || null,
    alloverLeague: matchesDb?.allover_league
      ? {
          cycleId: matchesDb.allover_league.cycleId,
          phase: matchesDb.allover_league.phase,
          champion: matchesDb.allover_league.champion ?? null,
          runnerUp: matchesDb.allover_league.runner_up ?? null,
          awards: matchesDb.allover_league.awards ?? null,
        }
      : digest.alloverLeagueSummary || null,
    fifaRankingsTop10,
    xgRobberies: xgRobberies.slice(0, 6),
    wildThrillersAndComebacks: wildThrillers.slice(0, 6),
    leagueUpsets: leagueUpsets.slice(0, 6),
    xgOverperformers: xgOverperformers.slice(0, 5),
    xgUnderperformers: xgUnderperformers.slice(0, 5),
    teenageBreakouts: teenageBreakouts.slice(0, 6),
    significantInjuries: digest.significantInjuries.slice(0, 5),
    blockbusterOrInterestingTransfers: transferStories.slice(0, 6),
    disciplineChaos: disciplineChaos.slice(0, 4),
    newAllTimeRecords: digest.newRecords,
    yearbookMilestonesAndHeadlines: {
      headlines: digest.headlines,
      milestones: digest.seasonMilestones.slice(0, 6),
      yearbookExcerpt: yearbookText ? yearbookText.slice(0, 2200) : '',
    },
  };
}
