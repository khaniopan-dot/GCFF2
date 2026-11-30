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
    title: '8th Generation: The Facility Update (Bookmarks, Week Sim & Facilities Roadmap)',
    releasedLabel: 'Current Engine (Active & In Development)',
    isCurrent: true,
    summary:
      'Initiates the 8th Generation milestone with user bookmarks, player transfer shortlists, and 1-week matchweek simulation, while charting the comprehensive roadmap for club infrastructure (stadiums, academies, scouting networks, internal staff) and dynamic retirement models.',
    liveFeatures: [
      {
        area: 'Bookmarks & Transfer Shortlist',
        summary:
          'Users can now bookmark club dossiers, league profiles, national teams, and player profiles with 1-click toggles across headers and table rows. A dedicated Transfer Shortlist view tracks target players season-over-season with real-time stats and valuations.',
      },
      {
        area: '1-Week Simulation Engine',
        summary:
          'Simulate step-by-step 1 week at a time directly from the top navigation bar, advancing weekly club operating expenses, squad wages, and player injury recovery countdowns without running a whole season.',
      },
      {
        area: 'Calibrated Anti-Inflation Market Economics',
        summary:
          'Exponential valuation curve ($20M–$180M+ for Tier 1 stars/generational, $1M–$10M for Tier 2), realistic release clauses, FFP cash caps, and balanced prize/commercial revenues vs. squad upkeep to prevent runaway cash hoarding.',
      },
      {
        area: 'Cross-Tier Head-to-Head & Universal Oracle Access',
        summary:
          'Head-to-Head explorer supports Tier 1 vs Tier 2 match-up rivalries, and the AI Desk Host has full tool-calling access across every roster, box score, and award archive with strict anti-hallucination grounding.',
      },
    ],
    upcomingRoadmap: [
      {
        area: 'Detailed Club Facilities & Stadium Upgrades',
        summary:
          'Each club will feature comprehensive facility ratings: stadium tier & capacity expansion, modern training complexes, medical centers, and youth academies.',
      },
      {
        area: 'Scouting Networks (Strict 4 Generational Player Cap)',
        summary:
          'Scouting department ratings will govern the archetype and quality of newcomers discovered by clubs, while strictly enforcing a hard ceiling of MAXIMUM 4 active Generational talents across the ENTIRE simulation world at any time.',
      },
      {
        area: 'Full Academy Development & Potential Ceilings',
        summary:
          'Youth academies will define how fast a player progresses and whether they can successfully unlock their full potential ceiling within that club environment.',
      },
      {
        area: 'Internal Staff (Medical, Coaching, Board Governance)',
        summary:
          'Medical staff creates major differences in injury rates, recovery speeds, and physical decline curves; coaching staff accelerates attribute growth; board governance oversees facility upgrade proposals and transfer budget limits.',
      },
      {
        area: 'Dynamic Retirements at Any Age & Career-Ending Injuries',
        summary:
          'Introduces natural probabilities of players retiring at any age (including rare premature retirements before age 34), rare longevity beyond age 37, and rare career-ending injuries.',
      },
    ],
    highlights: [
      {
        area: 'Bookmarks & Shortlist System',
        summary:
          '1-click pinning of clubs, leagues, nations, and player profiles with a dedicated Transfer Shortlist to track targets across seasons.',
      },
      {
        area: '1-Week Matchweek Simulation',
        summary:
          'Step-by-step weekly sim runner in top navbar updating weekly wages, operating costs, and injury recovery.',
      },
      {
        area: 'Club Facilities & Scouting Networks (Roadmap)',
        summary:
          'Planned detailed infrastructure where scouting networks determine newcomer intake profiles, strictly capping active generational talents at 4 per entire simulation world.',
      },
      {
        area: 'Academy Development & Internal Staff (Roadmap)',
        summary:
          'Planned academy ratings governing progression speed and potential ceiling achievement, with medical, coaching, and board staff governance.',
      },
      {
        area: 'Dynamic Retirement & Career-Ending Injuries (Roadmap)',
        summary:
          'Planned retirement adjustments adding rare early retirements before age 34, rare longevity past age 37, and rare career-ending injuries.',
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
