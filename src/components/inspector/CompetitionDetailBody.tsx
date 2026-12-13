import { useMemo, useState } from 'react';
import { Award, Flame, Globe, Shield, Sparkles, Trophy, Users } from 'lucide-react';
import { DOMESTIC_CUP_CONFIGS, getDomesticCupConfig } from '../../engine/constants';
import { formatWeekTag } from '../../utils/matchWeekHelpers';
import type {
  ChampionsKnockoutMatch,
  CompetitionProfileKind,
  InspectorTarget,
  MatchesDatabase,
  MatchResult,
  StateFile,
  YearbookDigest,
} from '../../types/gcff';
import { getCompetitionRollOfHonor } from '../../utils/worldAnalytics';
import { CompetitionLogo } from '../common/CompetitionLogo';
import { LeagueLogo } from '../common/LeagueLogo';
import { NationFlag } from '../common/NationFlag';

function knockoutToMatch(km: ChampionsKnockoutMatch): MatchResult {
  const parts = String(km.score || '0-0').split('-');
  const hg = Number.parseInt(parts[0] || '0', 10) || 0;
  const ag = Number.parseInt(parts[1] || '0', 10) || 0;
  return {
    h: km.home,
    a: km.away,
    sc: km.score,
    hg,
    ag,
    pos: km.pos ?? [0, 0],
    shots: km.shots ?? [0, 0],
    sot: km.sot ?? [0, 0],
    xg: km.xg ?? [0, 0],
    corners: km.corners,
    fouls: km.fouls,
    bigChances: km.bigChances,
    goalTypes: km.goalTypes,
    shotTypes: km.shotTypes,
    ev: km.ev ?? [],
    motm: km.motm ?? null,
    ratings: km.ratings ?? {},
    et: km.et,
    pens: km.pens ?? undefined,
    winner: km.winner,
    week: km.week,
    iconicGoals: km.iconicGoals,
    ...(km.isDerby ? { isDerby: true, rivalryLabel: km.rivalryLabel, rivalryIntensity: km.rivalryIntensity } : {}),
  };
}

interface CompetitionDetailBodyProps {
  compType: CompetitionProfileKind;
  id?: string;
  state: StateFile;
  matchesDb?: MatchesDatabase | null;
  digest?: YearbookDigest | null;
  onInspect: (t: InspectorTarget) => void;
}

type CompTab = 'current' | 'history';

interface CompetitionMetaDescriptor {
  title: string;
  subtitle: string;
  scopeLabel: string;
  accentColor: string;
  logoKey?: string;
  isNationComp: boolean;
  rulesSummary: string;
  ruleBadges: string[];
  qualificationNote: string;
  tier1Code?: string;
  tier2Code?: string;
  country?: string;
  prizeLine?: string;
}

export function CompetitionDetailBody({
  compType,
  id,
  state,
  matchesDb,
  digest,
  onInspect,
}: CompetitionDetailBodyProps) {
  const [tab, setTab] = useState<CompTab>('current');
  const year = state.meta?.year || 2026;

  const meta = useMemo<CompetitionMetaDescriptor>(() => {
    if (compType === 'domestic_cup') {
      const key = (id || 'EPL').toUpperCase();
      const cfg =
        DOMESTIC_CUP_CONFIGS[key] ||
        Object.values(DOMESTIC_CUP_CONFIGS).find((c) => c.id.toUpperCase() === key) ||
        getDomesticCupConfig(key, state.players?.[key]);

      const badges: string[] = [];
      badges.push(cfg.hasPreliminaryRound ? 'T2 Preliminary Round' : 'All-Clubs R32 Entry');
      badges.push(cfg.seedTopTeams ? 'Seeded Bracket' : 'Open Draw');
      badges.push(cfg.twoLeggedSemis ? '2-Legged Semi-Finals' : 'Single-Leg Knockouts');
      badges.push(cfg.straightToPensEarly ? 'Early Rounds Straight to Pens' : 'ET + Pens');
      if (cfg.lowerTierHomeAdvantage) badges.push('Lower-Tier Hosts Higher-Tier');

      return {
        title: cfg.name,
        subtitle: `${cfg.country} Domestic Knockout Cup (${cfg.tier1Code}${cfg.tier2Code ? ` + ${cfg.tier2Code}` : ''})`,
        scopeLabel: 'All-Tier Domestic Cup',
        accentColor: cfg.color,
        isNationComp: false,
        rulesSummary: cfg.ruleSummary,
        ruleBadges: badges,
        qualificationNote: `Every club from ${cfg.tier1Code} (Tier 1) and ${cfg.tier2Code || 'Tier 2'} enters this annual domestic trophy.`,
        tier1Code: cfg.tier1Code,
        tier2Code: cfg.tier2Code,
        country: cfg.country,
        prizeLine: `Winner $${cfg.winnerPrizeM.toFixed(1)}M · Runner-Up $${cfg.runnerUpPrizeM.toFixed(1)}M`,
      };
    }

    switch (compType) {
      case 'champions_cup':
        return {
          title: 'Champions Cup',
          subtitle: 'Premier Continental Club Competition',
          scopeLabel: 'Continental Tier 1',
          accentColor: '#F59E0B',
          logoKey: 'champions_cup',
          isNationComp: false,
          rulesSummary:
            '16 top clubs across domestic Top-Flight leagues clash in 4 seeded groups of 4, followed by single-leg Semi-Finals and the Champions Cup Final.',
          ruleBadges: ['16 Elite Clubs', '4 Groups of 4', 'Knockout Semis & Final', 'Golden Boot / MVP / Glove'],
          qualificationNote: 'Top league finishers & defending Champions Cup holders qualify automatically.',
        };
      case 'second_champions_cup':
        return {
          title: 'Second Champions Cup',
          subtitle: 'Continental Challenger Cup',
          scopeLabel: 'Continental Tier 2',
          accentColor: '#38BDF8',
          logoKey: 'second_champions_cup',
          isNationComp: false,
          rulesSummary:
            '16 chasing continental clubs compete across 4 balanced groups before high-stakes knockout Semi-Finals and Final.',
          ruleBadges: ['16 Contenders', '4 Groups of 4', 'Single-Leg Knockouts', 'Golden Boot / MVP / Glove'],
          qualificationNote: 'Next-best top-flight finishers outside the primary Champions Cup allocation.',
        };
      case 'cwc':
        return {
          title: 'Club World Cup',
          subtitle: 'Quadrennial Global Club Championship',
          scopeLabel: 'Quadrennial World Finals',
          accentColor: '#A78BFA',
          logoKey: 'cwc',
          isNationComp: false,
          rulesSummary:
            'Held every 4 years alongside top global clubs in expanded group stages followed by a full 64-club-scale knockout gauntlet.',
          ruleBadges: ['Every 4 Years', 'Group Stage', 'R64 → Final Knockout', 'Global Club Crown'],
          qualificationNote: 'Top clubs from every division battle for supreme club prestige.',
        };
      case 'world_cup':
        return {
          title: 'FIFA World Cup',
          subtitle: 'Quadrennial International Championship',
          scopeLabel: '32 National Teams',
          accentColor: '#FBBF24',
          logoKey: 'world_cup',
          isNationComp: true,
          rulesSummary:
            'Held every 4 years (years ≡ 2 mod 4): 32 national teams compete across 8 groups of 4, progressing to R16, QF, SF, 3rd-Place Playoff & Final.',
          ruleBadges: ['Every 4 Years', '32 Nations · 8 Groups', 'R16 → Final + 3rd Place', 'Golden Ball / Boot / Glove / Young'],
          qualificationNote: 'All 32 active national federations qualify directly for the global finals.',
        };
      case 'nations_league':
        return {
          title: 'European Nations League',
          subtitle: 'Biennial Two-Division European International League',
          scopeLabel: '14 European Nations',
          accentColor: '#60A5FA',
          logoKey: 'nations_league',
          isNationComp: true,
          rulesSummary:
            'Runs across 2-year international cycles: League A (2 groups of 4) and League B (2 groups of 3). Group A winners advance to Final Four; bottom A drops to B while B winners promote.',
          ruleBadges: ['2-Year Cycle', 'League A & League B', 'Promo / Relegation', 'Final Four Playoffs'],
          qualificationNote: 'Contested by all 14 UEFA-region national teams with FIFA ranking stakes.',
        };
      case 'allover_league':
      default:
        return {
          title: 'Allover World League',
          subtitle: 'Biennial Rest-of-World International Championship',
          scopeLabel: '18 Non-European Nations',
          accentColor: '#10B981',
          logoKey: 'allover_league',
          isNationComp: true,
          rulesSummary:
            '18 non-European national teams across 4 groups battle over 2-year cycles before top group qualifiers enter Quarter-Finals, Semi-Finals, and Final.',
          ruleBadges: ['2-Year Cycle', '18 Rest-of-World Nations', '4 Groups → QF/SF/Final', 'MVP / Top Scorer / Glove'],
          qualificationNote: 'Brings together South America, Africa, Asia, and North/Central America.',
        };
    }
  }, [compType, id, state.players]);

  const rollOfHonor = useMemo(
    () => getCompetitionRollOfHonor(state, compType, meta.tier1Code || id),
    [state, compType, meta.tier1Code, id]
  );

  // Extract current edition snapshot
  const currentEdition = useMemo(() => {
    const dCup =
      compType === 'domestic_cup'
        ? matchesDb?.domestic_cups?.[meta.tier1Code || id || 'EPL'] ||
          Object.values(matchesDb?.domestic_cups || {}).find(
            (c) => c.tier1Code === meta.tier1Code || c.id === id
          )
        : null;
    const dCupAward =
      compType === 'domestic_cup'
        ? digest?.domesticCupAwards?.[meta.tier1Code || id || 'EPL'] ||
          Object.values(digest?.domesticCupAwards || {}).find(
            (c) => c.tier1Code === meta.tier1Code
          )
        : null;

    if (compType === 'domestic_cup') {
      const champ = dCup?.champion || dCupAward?.champion || null;
      const runner = dCup?.runner_up || dCupAward?.runner_up || null;
      const boot = dCup?.golden_boot || dCupAward?.golden_boot || null;
      const mvp = dCup?.mvp || dCupAward?.mvp || null;
      const glove = dCup?.golden_glove || dCupAward?.golden_glove || null;
      const rounds = dCup?.rounds || {};
      const giantKillings = dCup?.giant_killings || [];
      return { champ, runner, boot, mvp, glove, rounds, giantKillings };
    }

    if (compType === 'champions_cup') {
      const cc = matchesDb?.champions_cup;
      return {
        champ: cc?.champion || null,
        runner: cc?.runner_up || null,
        boot: digest?.championsAwards?.golden_boot || null,
        mvp: digest?.championsAwards?.mvp || null,
        glove: digest?.championsAwards?.golden_glove || null,
      };
    }
    if (compType === 'second_champions_cup') {
      const scc = matchesDb?.second_champions_cup;
      return {
        champ: scc?.champion || null,
        runner: scc?.runner_up || null,
        boot: digest?.secondChampionsAwards?.golden_boot || null,
        mvp: digest?.secondChampionsAwards?.mvp || null,
        glove: digest?.secondChampionsAwards?.golden_glove || null,
      };
    }
    if (compType === 'cwc') {
      return {
        champ: matchesDb?.cup?.champion || digest?.cupAwards?.champion || null,
        runner: null,
        boot: digest?.cupAwards?.golden_boot || null,
        mvp: null,
        glove: null,
      };
    }
    if (compType === 'world_cup') {
      const wc = matchesDb?.world_cup || digest?.worldCupSummary;
      return {
        champ: wc?.champion || null,
        runner: wc?.runner_up || null,
        third: wc?.third_place || null,
        boot: wc?.awards?.golden_boot ? { name: wc.awards.golden_boot.name, club: wc.awards.golden_boot.nation, g: wc.awards.golden_boot.g } : null,
        mvp: wc?.awards?.golden_ball ? { name: wc.awards.golden_ball.name, club: wc.awards.golden_ball.nation, r: wc.awards.golden_ball.r } : null,
        glove: wc?.awards?.golden_glove ? { name: wc.awards.golden_glove.name, club: wc.awards.golden_glove.nation, cs: wc.awards.golden_glove.cs } : null,
      };
    }
    if (compType === 'nations_league') {
      const nl = matchesDb?.nations_league || digest?.nationsLeagueSummary;
      return {
        champ: nl?.champion || null,
        runner: nl?.runner_up || null,
        phase: nl?.phase || null,
        boot: nl?.awards?.top_scorer ? { name: nl.awards.top_scorer.name, club: nl.awards.top_scorer.nation, g: nl.awards.top_scorer.g } : null,
        mvp: nl?.awards?.mvp ? { name: nl.awards.mvp.name, club: nl.awards.mvp.nation, r: nl.awards.mvp.r } : null,
        glove: nl?.awards?.golden_glove ? { name: nl.awards.golden_glove.name, club: nl.awards.golden_glove.nation, cs: nl.awards.golden_glove.cs } : null,
      };
    }
    const al = matchesDb?.allover_league || digest?.alloverLeagueSummary;
    return {
      champ: al?.champion || null,
      runner: al?.runner_up || null,
      phase: al?.phase || null,
      boot: al?.awards?.top_scorer ? { name: al.awards.top_scorer.name, club: al.awards.top_scorer.nation, g: al.awards.top_scorer.g } : null,
      mvp: al?.awards?.mvp ? { name: al.awards.mvp.name, club: al.awards.mvp.nation, r: al.awards.mvp.r } : null,
      glove: al?.awards?.golden_glove ? { name: al.awards.golden_glove.name, club: al.awards.golden_glove.nation, cs: al.awards.golden_glove.cs } : null,
    };
  }, [compType, id, meta.tier1Code, matchesDb, digest]);

  const inspectEntity = (name: string) => {
    if (meta.isNationComp) onInspect({ kind: 'nation', name });
    else onInspect({ kind: 'club', name });
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="rounded-lg border border-white/10 bg-[#121824] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {meta.logoKey ? (
              <CompetitionLogo competition={meta.logoKey} size="xl" alt={meta.title} />
            ) : (
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-[#0B0F17]"
                style={{ boxShadow: `0 0 24px ${meta.accentColor}26`, borderColor: `${meta.accentColor}55` }}
              >
                <Trophy className="h-7 w-7" style={{ color: meta.accentColor }} />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded border px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    color: meta.accentColor,
                    borderColor: `${meta.accentColor}55`,
                    backgroundColor: `${meta.accentColor}14`,
                  }}
                >
                  {meta.scopeLabel}
                </span>
                {meta.country && (
                  <button
                    type="button"
                    onClick={() => onInspect({ kind: 'nation', name: meta.country! })}
                    className="inline-flex items-center gap-1.5 rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-slate-200 hover:border-emerald-400/40"
                  >
                    <NationFlag nation={meta.country} size="xs" />
                    <span>{meta.country}</span>
                  </button>
                )}
              </div>
              <h2 className="mt-1.5 font-display text-2xl font-bold text-slate-100">{meta.title}</h2>
              <p className="mt-0.5 text-xs text-slate-400">{meta.subtitle}</p>
              {meta.prizeLine && (
                <p className="mt-1 font-mono text-[11px] text-emerald-300/90">{meta.prizeLine}</p>
              )}
            </div>
          </div>

          {compType === 'domestic_cup' && meta.tier1Code && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onInspect({ kind: 'league', code: meta.tier1Code! })}
                className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400/40"
              >
                <LeagueLogo code={meta.tier1Code} size="xs" />
                <span>{meta.tier1Code}</span>
              </button>
              {meta.tier2Code && state.players?.[meta.tier2Code] && (
                <button
                  type="button"
                  onClick={() => onInspect({ kind: 'league', code: meta.tier2Code! })}
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-[#0B0F17] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-teal-400/40"
                >
                  <LeagueLogo code={meta.tier2Code} size="xs" />
                  <span>{meta.tier2Code}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Ruleset Banner */}
        <div className="mt-4 rounded-md border border-white/10 bg-[#0B0F17]/80 p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {meta.ruleBadges.map((b) => (
              <span
                key={b}
                className="rounded border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300"
              >
                {b}
              </span>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{meta.rulesSummary}</p>
          <p className="mt-1 text-[11px] text-slate-500">{meta.qualificationNote}</p>
        </div>

        {/* Sub-tabs */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setTab('current')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'current'
                ? 'bg-amber-400 text-[#0B0F17]'
                : 'border border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
            }`}
          >
            Season {year} Edition
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'history'
                ? 'bg-amber-400 text-[#0B0F17]'
                : 'border border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
            }`}
          >
            Roll of Honor ({rollOfHonor.pastEditions.length})
          </button>
        </div>
      </div>

      {tab === 'current' && (
        <div className="space-y-4">
          {/* Podium / Holders */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-amber-400/30 bg-[#121824] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                <Trophy className="h-3.5 w-3.5" />
                <span>Season {year} Champion</span>
              </div>
              {currentEdition.champ ? (
                <button
                  type="button"
                  onClick={() => inspectEntity(currentEdition.champ!)}
                  className="mt-2 inline-flex items-center gap-2 font-display text-lg font-bold text-slate-100 hover:text-amber-300"
                >
                  {meta.isNationComp && <NationFlag nation={currentEdition.champ} size="sm" />}
                  <span>{currentEdition.champ}</span>
                </button>
              ) : (
                <p className="mt-2 text-xs text-slate-400">
                  {'phase' in currentEdition && currentEdition.phase === 'YEAR_1_GROUPS'
                    ? 'Cycle in Year 1 Group Phase — Champion crowned next season.'
                    : 'Not yet decided or off-cycle this season.'}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <Shield className="h-3.5 w-3.5" />
                <span>Runner-Up</span>
              </div>
              {currentEdition.runner ? (
                <button
                  type="button"
                  onClick={() => inspectEntity(currentEdition.runner!)}
                  className="mt-2 inline-flex items-center gap-2 font-display text-lg font-bold text-slate-200 hover:text-amber-300"
                >
                  {meta.isNationComp && <NationFlag nation={currentEdition.runner} size="sm" />}
                  <span>{currentEdition.runner}</span>
                </button>
              ) : (
                <p className="mt-2 text-xs text-slate-500">—</p>
              )}
            </div>
          </div>

          {/* Individual Awards Strip */}
          {(currentEdition.boot || currentEdition.mvp || currentEdition.glove) && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Award className="h-3.5 w-3.5 text-amber-400" />
                <span>Tournament Individual Honors ({year})</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {currentEdition.boot && (
                  <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">Golden Boot</div>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'player', name: currentEdition.boot!.name })}
                      className="mt-1 block text-left text-sm font-semibold text-amber-300 hover:underline"
                    >
                      {currentEdition.boot.name}
                    </button>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {currentEdition.boot.club} ·{' '}
                      <span className="font-mono text-slate-200">{currentEdition.boot.g}G</span>
                    </div>
                  </div>
                )}
                {currentEdition.mvp && (
                  <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">
                      {compType === 'world_cup' ? 'Golden Ball' : 'Tournament MVP'}
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'player', name: currentEdition.mvp!.name })}
                      className="mt-1 block text-left text-sm font-semibold text-emerald-300 hover:underline"
                    >
                      {currentEdition.mvp.name}
                    </button>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {currentEdition.mvp.club} ·{' '}
                      <span className="font-mono text-slate-200">{currentEdition.mvp.r.toFixed(2)}★</span>
                    </div>
                  </div>
                )}
                {currentEdition.glove && (
                  <div className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-3">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500">Golden Glove</div>
                    <button
                      type="button"
                      onClick={() => onInspect({ kind: 'player', name: currentEdition.glove!.name })}
                      className="mt-1 block text-left text-sm font-semibold text-sky-300 hover:underline"
                    >
                      {currentEdition.glove.name}
                    </button>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {currentEdition.glove.club} ·{' '}
                      <span className="font-mono text-slate-200">{currentEdition.glove.cs} CS</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Giant Killings (Domestic Cup) */}
          {'giantKillings' in currentEdition &&
            currentEdition.giantKillings &&
            currentEdition.giantKillings.length > 0 && (
              <div className="rounded-lg border border-violet-400/25 bg-[#121824] p-4">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-300">
                  <Flame className="h-3.5 w-3.5" />
                  <span>Cup Giant-Killings ({currentEdition.giantKillings.length})</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {currentEdition.giantKillings.map((gk, idx) => (
                    <div
                      key={`${gk.round}-${gk.winner}-${idx}`}
                      className="flex items-center justify-between rounded-md border border-white/10 bg-[#0B0F17]/80 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-mono text-[10px] text-violet-300">{gk.round}</span>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: gk.winner })}
                            className="font-semibold text-emerald-300 hover:underline"
                          >
                            {gk.winner} (T{gk.winnerTier})
                          </button>
                          <span className="text-slate-500">bt</span>
                          <button
                            type="button"
                            onClick={() => onInspect({ kind: 'club', name: gk.loser })}
                            className="text-slate-300 hover:underline"
                          >
                            {gk.loser} (T{gk.loserTier})
                          </button>
                        </div>
                      </div>
                      <span className="font-mono font-bold text-slate-100">
                        {gk.score}
                        {gk.pens ? ` (${gk.pens})` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

          {/* Domestic Cup Bracket & Knockout Rounds */}
          {compType === 'domestic_cup' && 'rounds' in currentEdition && currentEdition.rounds && Object.keys(currentEdition.rounds).length > 0 && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4 space-y-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-400">
                <div className="flex items-center gap-2">
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Tournament Rounds &amp; Match Results</span>
                </div>
                <span className="text-[10px] text-slate-500 font-normal normal-case">Click match score for pitch breakdown</span>
              </div>
              <div className="space-y-4">
                {(() => {
                  const roundOrder = ['FINAL', 'SF Leg 2', 'SF', 'SF Leg 1', 'QF', 'R16', 'Opening', 'R32', 'R24', 'Prelim'];
                  const entries = Object.entries(currentEdition.rounds);
                  entries.sort((a, b) => {
                    const ia = roundOrder.indexOf(a[0]);
                    const ib = roundOrder.indexOf(b[0]);
                    if (ia !== -1 && ib !== -1) return ia - ib;
                    if (ia !== -1) return -1;
                    if (ib !== -1) return 1;
                    return a[0].localeCompare(b[0]);
                  });
                  return entries.map(([roundName, matches]) => (
                    <div key={roundName} className="space-y-2">
                      <div className="font-mono text-xs font-semibold text-amber-300/90 flex items-center justify-between">
                        <span>{roundName}</span>
                        <span className="text-[10px] text-slate-500 font-normal">{matches.length} fixture{matches.length === 1 ? '' : 's'}</span>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {matches.map((m, mIdx) => (
                          <div
                            key={`${roundName}_${mIdx}`}
                            className="flex items-center justify-between rounded-md border border-white/10 bg-[#0B0F17]/70 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1 truncate">
                              <div className="flex items-center gap-1.5 truncate">
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: m.home })}
                                  className={`truncate hover:underline ${m.winner === m.home ? 'font-semibold text-amber-300' : 'text-slate-300'}`}
                                >
                                  {m.home}
                                </button>
                                <span className="text-slate-600 text-[10px]">vs</span>
                                <button
                                  type="button"
                                  onClick={() => onInspect({ kind: 'club', name: m.away })}
                                  className={`truncate hover:underline ${m.winner === m.away ? 'font-semibold text-amber-300' : 'text-slate-300'}`}
                                >
                                  {m.away}
                                </button>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                                <span className="rounded border border-sky-400/30 bg-sky-400/10 px-1 py-0.2 text-sky-300">
                                  {formatWeekTag(m, { competition: meta.title, stage: roundName })}
                                </span>
                                <span>
                                  {roundName.includes('Leg 1')
                                    ? '1st Leg'
                                    : m.winner
                                    ? roundName.includes('Leg 2')
                                      ? `Adv (Agg): ${m.winner}`
                                      : roundName === 'FINAL'
                                      ? `Champion: ${m.winner}`
                                      : `Adv: ${m.winner}`
                                    : 'Drawn'}
                                  {m.pens ? ` (${m.pens.H}-${m.pens.A}p)` : m.et ? ' (AET)' : ''}
                                  {m.motm ? ` · MOTM: ${m.motm}` : ''}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                onInspect({
                                  kind: 'match',
                                  match: knockoutToMatch(m),
                                  title: `${meta.title} · ${roundName}`,
                                  subtitle: m.motm ? `MOTM: ${m.motm}` : undefined,
                                })
                              }
                              className="shrink-0 ml-2 rounded border border-white/10 bg-[#121824] px-2 py-1 font-mono text-xs font-bold text-amber-400 hover:border-amber-400/50 tabular-nums"
                            >
                              {m.score}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {/* Participating Domestic Cup Clubs Summary */}
          {compType === 'domestic_cup' && meta.tier1Code && (
            <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
                <Users className="h-3.5 w-3.5 text-amber-400" />
                <span>Participating League Tiers</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[meta.tier1Code, meta.tier2Code].filter(Boolean).map((lgCode) => {
                  const lg = state.players?.[lgCode!];
                  if (!lg) return null;
                  const clubs = Object.keys(lg.clubs || {});
                  return (
                    <div key={lgCode} className="rounded-md border border-white/10 bg-[#0B0F17]/75 p-3">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => onInspect({ kind: 'league', code: lgCode! })}
                          className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 hover:underline"
                        >
                          <LeagueLogo code={lgCode!} size="xs" />
                          <span>
                            {lgCode} · {lg.name}
                          </span>
                        </button>
                        <span className="font-mono text-[11px] text-slate-400">{clubs.length} clubs</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-4">
          {/* All-Time Title Leaderboard */}
          <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>All-Time Title Leaders</span>
            </div>
            {rollOfHonor.leaderboard.length === 0 ? (
              <p className="text-xs text-slate-500">No historical editions recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">#</th>
                      <th className="py-2 pr-3">{meta.isNationComp ? 'Nation' : 'Club'}</th>
                      <th className="py-2 pr-3 text-right">Titles</th>
                      <th className="py-2 pr-3 text-right">Finals</th>
                      <th className="py-2">Years Won</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {rollOfHonor.leaderboard.map((row, idx) => (
                      <tr key={row.name} className="hover:bg-white/[0.02]">
                        <td className="py-2 pr-3 font-mono text-slate-500">{idx + 1}</td>
                        <td className="py-2 pr-3">
                          <button
                            type="button"
                            onClick={() => inspectEntity(row.name)}
                            className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-300"
                          >
                            {meta.isNationComp && <NationFlag nation={row.name} size="xs" />}
                            <span>{row.name}</span>
                          </button>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono font-bold text-amber-400">{row.titles}</td>
                        <td className="py-2 pr-3 text-right font-mono text-slate-400">{row.finals}</td>
                        <td className="py-2 font-mono text-[11px] text-slate-400">
                          {row.years.slice(-6).join(', ')}
                          {row.years.length > 6 ? ` (+${row.years.length - 6})` : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Season-by-Season Past Editions */}
          <div className="rounded-lg border border-white/10 bg-[#121824] p-4">
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              <Globe className="h-3.5 w-3.5 text-sky-400" />
              <span>Season-by-Season Archive</span>
            </div>
            {rollOfHonor.pastEditions.length === 0 ? (
              <p className="text-xs text-slate-500">Complete a season to populate past winners.</p>
            ) : (
              <div className="divide-y divide-white/5">
                {rollOfHonor.pastEditions.map((ed) => (
                  <div key={ed.year} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                    <div className="flex items-center gap-3">
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono font-semibold text-amber-300">
                        {ed.year}
                      </span>
                      <button
                        type="button"
                        onClick={() => inspectEntity(ed.champion)}
                        className="inline-flex items-center gap-1.5 font-semibold text-slate-100 hover:text-amber-300"
                      >
                        {meta.isNationComp && <NationFlag nation={ed.champion} size="xs" />}
                        <span>{ed.champion}</span>
                      </button>
                      {ed.runnerUp && (
                        <span className="text-slate-500">
                          def.{' '}
                          <button
                            type="button"
                            onClick={() => inspectEntity(ed.runnerUp!)}
                            className="text-slate-300 hover:underline"
                          >
                            {ed.runnerUp}
                          </button>
                        </span>
                      )}
                    </div>
                    {ed.extra && <span className="font-mono text-[11px] text-slate-400">{ed.extra}</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
