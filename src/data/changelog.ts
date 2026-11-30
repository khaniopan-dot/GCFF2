export interface GenerationHighlight {
  area: string;
  summary: string;
}

export interface GenerationHighlight {
  area: string;
  summary: string;
}

export interface GenerationRelease {
  generation: string;
  title: string;
  releasedLabel: string;
  isCurrent?: boolean;
  summary: string;
  highlights: GenerationHighlight[];
  liveFeatures?: GenerationHighlight[];
  upcomingRoadmap?: GenerationHighlight[];
}

export const CURRENT_GENERATION = 'Gen-8';

export const GENERATION_CHANGELOG: GenerationRelease[] = [
  {
    generation: 'Gen-8',
    title: '8th Generation: The Facility Update',
    releasedLabel: 'Current Engine (Live)',
    isCurrent: true,
    summary:
      'Completes the 8th Generation Facility Update: 0–100 club infrastructure (Academies with club potential ceilings, Scouting networks with ≤82 OVR newcomer caps & strict 4-Generational global limit, Training Complexes, Medical Centers, and demand-driven Stadium Tiers), 5-member Coaching & Medical departments, Smart Board governance with distinct Club Cultures, Dynamic Retirements & Career-Ending Injuries, 1-Week Simulation, and Bookmarks/Shortlists.',
    liveFeatures: [
      {
        area: 'Club Infrastructure (0–100) & Tiered Baseline Parity',
        summary:
          'Every club now operates a Youth Academy, Scouting Network, Training Complex, Medical Center (all 0–100), and Tier 1–5 Stadium Complex. Tier 2 divisions strictly start below Tier 1 baselines, and facilities contribute subtle annual reputation drift alongside league finishes and matchdays.',
      },
      {
        area: 'Scouting Networks & Hard ≤82 OVR Newcomer Cap',
        summary:
          'Scouting (0–100) drives youth intake quality and wonderkid odds without OVR inflation—even Generational newcomers (93–99 potential) now enter at ≤82 OVR and grow through the system, while maintaining a strict cap of MAX 4 active Generational talents worldwide.',
      },
      {
        area: 'Academies, Training Complex & Potential Ceilings',
        summary:
          'Academy ratings regulate player growth speed AND impose a club development ceiling until upgraded or the player moves on. Training Complexes accelerate development and soften age 27–32 decline.',
      },
      {
        area: 'Coaching Staff (Max 5) & Positional Specialties',
        summary:
          'Each coach has a full profile (age, nation, rating, wages, contract) and up to 2 specialties (Defensive, Attacking, Midfield, Mental). Matched coaches multiply positional growth and unlock rare +1/+2 potential breakthroughs.',
      },
      {
        area: 'Medical Center & Medical Staff (Max 5)',
        summary:
          'Medical specialists (Head Physio, Sports Scientist, Rehab Specialist, Trauma Doctor, Conditioning Coach) work with the Medical Center to cut injury rates, lower career-ending injury risk, and accelerate weekly rehab recovery.',
      },
      {
        area: 'Smart Board Governance, Club Culture & Stadium Demand',
        summary:
          'Boards follow distinct Club Cultures (Scouting-First, Academy Factory, Infrastructure-First, Galáctico Spenders, Balanced Ambition), audit/fire corrupt or underperforming staff, hire replacements, resolve morale/contract issues, and invest surpluses (e.g., underdog title windfalls) into facility & stadium expansions tied to live ticket demand.',
      },
      {
        area: 'Dynamic Retirements at Any Age & Career-Ending Injuries',
        summary:
          'Players can rarely retire before age 33 due to early decline, lack of minutes, motivation, or career-ending match injuries—while elite veterans and goalkeepers can rarely play past age 38 up to 42.',
      },
      {
        area: 'Bookmarks, Shortlists & 1-Week Simulation',
        summary:
          '1-click bookmarks and transfer shortlists across views, paired with step-by-step 1-week simulation deducting weekly wages/facility upkeep and advancing injury recovery.',
      },
      {
        area: 'Tier 2 Wage & Financial Parity (Economy v3)',
        summary:
          'Recalibrates Tier 2 player/staff wage scales, non-player facility upkeep, revenue-anchored wage & transfer budgets, cross-tier transfer wage expectations, and standard relegation wage-drop clauses (+ 1-year parachute solidarity) so Tier 2 clubs operate sustainably without systemic deficits.',
      },
    ],
    upcomingRoadmap: [],
    highlights: [
      {
        area: 'Facilities (0–100) & Demand-Driven Stadiums',
        summary:
          'Academies, Scouting Networks, Training Complexes, Medical Centers, and Tier 1–5 Stadiums (Tier 2 < Tier 1 baseline) integrated across matchday revenue, upkeep, reputation drift, Club Inspector, Database, and Sandbox/Live Editors.',
      },
      {
        area: '≤82 OVR Newcomers & Max 4 Generational Cap',
        summary:
          'Every newly generated player spawns at ≤82 OVR (including 94–99 potential Generational prodigies) shaped by club Scouting quality while capping active Generational players at 4 globally.',
      },
      {
        area: 'Coaching & Medical Departments (Max 5 Each)',
        summary:
          'Full staff profiles with aging, retirement, corruption audits, firing/hiring, 1–2 coach specialties multiplying player growth & rare potential bumps, and medical staff reducing injuries & speeding recovery.',
      },
      {
        area: 'Smart Board Governance & Club Cultures',
        summary:
          'Club boards invest windfall & surplus cash by Club Culture (while upholding bare-minimum facility floors), oversee staff, stabilize dressing-room morale, and protect key contracts.',
      },
      {
        area: 'Dynamic Retirement & Career-Ending Injuries',
        summary:
          'Rare early retirements before age 33 (including career-ending matchday injuries) and longevity up to age 42 across match timelines, forecasts, and yearbooks.',
      },
      {
        area: 'Tier 2 Financial & Wage Sustainability (Economy v3)',
        summary:
          'Fixes Tier 2 structural deficits via Tier 2 wage/staff scaling, revenue-anchored wage & transfer budgets, relegation wage clauses + 1-year parachute solidarity, and automatic Economy v3 save migration.',
      },
    ],
  },
  {
    generation: 'Gen-7.5',
    title: 'Promotion & Relegation Pyramids, Tier 2 Divisions, 2nd Champions Cup & 192-Club CWC',
    releasedLabel: 'Previous Milestone',
    summary:
      'Doubles the domestic club universe from 96 to 192 clubs by introducing 6 full Tier 2 feeder divisions with annual 3-up / 3-down promotion & relegation, the Second Champions Cup, tiered prestige/finances, and an expanded 192-club Club World Cup.',
    highlights: [
      {
        area: '6 Tier 2 Divisions & Promotion / Relegation',
        summary:
          'Every Tier 1 league (RPL, EPL, EFL, GNL, FNL, SFD) now pairs with a full 16-club Tier 2 counterpart (RPL2, EPL2, EFL2, GNL2, FNL2, SFD2). The bottom 3 of Tier 1 are relegated and the top 3 of Tier 2 are promoted each year, with full multi-tier club division histories and season transfer logs.',
      },
      {
        area: 'Second Champions Cup & Tiered Economics',
        summary:
          'Top 2 clubs per Tier 2 division qualify for the Second Champions Cup (2 groups of 6 + Semifinals & Final with Golden Boot, MVP, and Golden Glove). Tier 2 leagues feature lower wealth multipliers, prize pools, prestige, Ballon d’Or ballot weighting, and rarer international call-ups while keeping Tier 2-to-Tier 1 step-up transfers open for breakout stars.',
      },
      {
        area: '192-Club Club World Cup Expansion & OAT Parity',
        summary:
          'Quadrennial Club World Cup expands to 32 groups of 6 and a 64-team R64→Final knockout bracket featuring both Tier 1 and Tier 2 clubs directly, while OAT career rankings and leaderboards support cross-tier evaluation and filtering.',
      },
      {
        area: 'Tier-Aware Studio UI & Division Archives',
        summary:
          'Adds Tier 1 / Tier 2 switchers across Overview, Database, Competitions, Awards, Records, and Sandbox tabs without cluttering tables, plus full Club & Player Division History timelines, Morale & Reputation meters, and Promotion/Relegation Movers tracking.',
      },
      {
        area: 'Calibrated Transfer Market & Anti-Inflation Economy',
        summary:
          'Recalibrates player market valuations (~$20M–$180M+ for Tier 1 starters, stars, and generational talents; ~$1M–$10M for Tier 2 players), aligns release clauses and FFP transfer budget caps with annual revenue, balances prize/TV payouts vs. wages/upkeep to stop multi-season cash hoarding, and automatically migrates existing saves to economy_version 2.',
      },
    ],
  },
  {
    generation: 'Gen-7',
    title: 'Full Club Economy, Functional Tactics Engine, SVG Flags & Studio Polish',
    releasedLabel: 'Previous Milestone',
    summary:
      'Transforms GCFF Studio from a rating-driven match simulator into a deeply interconnected football economy and tactical simulation engine, paired with isolated workspace workflows and streamlined navigation.',
    highlights: [
      {
        area: 'Club Financial Economy',
        summary:
          'Tracks club cash balance, transfer budgets, weekly wage bills vs. wage budgets, TV broadcast deals, matchday ticket revenue (scaled by stadium capacity & league position), commercial sponsors, academy & stadium upkeep, and prize payouts across leagues, Champions Cup, and Club World Cup—with multi-season P&L ledgers and anti-bankruptcy safeguards.',
      },
      {
        area: 'Realistic Transfers, Renewals & Bosmans',
        summary:
          'Enforces transfer & wage budgets on every deal, processes squad contract renewals, runs Bosman free transfers for expiring players, evaluates club untouchable/valuation logic, and logs collapsed deals with exact failure reasons in a Rejected Transfers feed.',
      },
      {
        area: '100% Functional Tactical Sliders & Dual Formations',
        summary:
          'All 7 tactical sliders (Attacking Width, Tempo, Passing Directness, Defensive Line, Pressing Intensity, Creative Freedom, Time Wasting), all 11 team instructions, and In-Possession vs. Out-of-Possession formations directly govern possession, shot volume, xG quality, goal types, fouls/cards, and second-half fatigue—plus 5 new styles (Fluid Counter, Mid-Block Press, Positional Play, Low-Block Counter, Inverted Fullbacks).',
      },
      {
        area: 'Cross-Platform SVG Country Flags',
        summary:
          'Replaces inconsistent OS flag emojis with a crisp vector <NationFlag /> component across all 32 nations, leagues, clubs, players, awards, and sandbox tools.',
      },
      {
        area: 'Isolated Preset-Free Sandbox',
        summary:
          'Sandbox databases start completely blank with zero presets and remain 100% isolated from normal worlds unless explicitly launched or selected during world creation.',
      },
      {
        area: 'Navigation, Overview & AI Chat Comforts',
        summary:
          'Non-scrollable top navbar, Overview opens cleanly at the top of the page with quick section anchors and Back-to-Top button, plus bounded AI chat scrolling with up to 250 persisted messages, Question Jump Index, and collapsible long answers.',
      },
    ],
  },
  {
    generation: 'Gen-6',
    title: 'Sandbox Pre-Game Editor, Custom Cups, Tactical Pitch & Gemini AI Oracle',
    releasedLabel: 'Previous Milestone',
    summary:
      'Introduced user-authored worlds, custom cup rules, visual pitch formations, live mid-save editing, and tool-assisted AI analysis.',
    highlights: [
      {
        area: 'Sandbox Pre-Game Editor & Custom Cups',
        summary:
          'Added full editors for leagues, clubs, players, custom 11-slot pitch coordinates, tactical philosophy sliders, and configurable cup competitions (group + knockout, super cups, round-robin).',
      },
      {
        area: 'In-Game Live Editor & Tactical Pitch',
        summary:
          'Enabled mid-universe editing of players, clubs, managers, and transfers alongside visual formation pitch rendering.',
      },
      {
        area: 'AI Universe Oracle & Season Talk',
        summary:
          'Added Gemini tool-calling queries across saved seasons, match box scores, player histories, H2H records, and automated Season Talk storyline digests.',
      },
    ],
  },
  {
    generation: 'Gen-5',
    title: 'Career Peaks, Multi-Season Player Snapshots, Top-100 Ballon d’Or & H2H',
    releasedLabel: 'Archive Era',
    summary:
      'Expanded historical storytelling and archival depth for multi-decade universes.',
    highlights: [
      {
        area: 'Career Peaks & Season Logs',
        summary:
          'Tracked each player’s peak OVR, peak year, peak club, and complete season-by-season stat snapshots across active and retired archives.',
      },
      {
        area: '500-Coach Ballon d’Or Top 100 & H2H Explorer',
        summary:
          'Expanded the annual Ballon d’Or ballot from Top 10 to Top 100 rankings and added all-time Club, Nation, and Player Head-to-Head explorers.',
      },
    ],
  },
  {
    generation: 'Gen-4',
    title: '32-Nation International Ecosystem & Full Match Events',
    releasedLabel: 'Archive Era',
    summary:
      'Added full international football cycles on top of the 96-club domestic & continental calendar.',
    highlights: [
      {
        area: 'World Cup, Nations League & Allover World League',
        summary:
          'Implemented 32 national teams with FIFA World Rankings, quadrennial World Cups, European Nations League divisions, Allover World League, and international Golden Ball awards.',
      },
      {
        area: 'Minute-by-Minute Match Timelines',
        summary:
          'Simulated shots, xG, big chances, corners, cards, substitutions, player match ratings, and MOTM awards across every competition.',
      },
    ],
  },
  {
    generation: 'Gen-1 – Gen-3',
    title: 'Core 96-Club Universe & TypeScript Web Worker Engine',
    releasedLabel: 'Foundation',
    summary:
      'Ported the original Python football simulation engine into an interactive browser studio with Web Worker execution and IndexedDB persistence.',
    highlights: [
      {
        area: '6 Leagues & 96 Clubs',
        summary:
          'Built the 6 domestic divisions (RPL, EPL, EFL, GNL, FNL, SFD), annual Champions Cup, quadrennial 96-club Club World Cup, youth newgen pipelines, and plain-text yearbook exports.',
      },
    ],
  },
];
