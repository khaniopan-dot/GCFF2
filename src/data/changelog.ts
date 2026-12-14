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

export const CURRENT_GENERATION = 'Gen-14';

export const GENERATION_CHANGELOG: GenerationRelease[] = [
  {
    generation: 'Gen-14',
    title: '14th Generation: Intelligent Transfer AI, High-Velocity Squad Building, Cloud Sync & High-Performance Storage',
    releasedLabel: 'Current Generation',
    isCurrent: true,
    summary:
      'Generation 14 elevates GCFF Studio with intelligent transfer market AI and strategic squad building, realistic transfer volumes with newly promoted club influxes, seamless Google Drive cloud backups, international integration in career goals and shot DNA, calibrated matchday home advantage, and an ultra-compressed IndexedDB storage engine cutting browser footprint by 75–85%.',
    liveFeatures: [
      {
        area: 'Intelligent Transfer AI & Strategic Squad Building',
        summary:
          'Clubs now make smart roster evaluations: selling surplus quality players when holding heavy positional depth to raise funds or trim wages (e.g. selling an extra striker to buy a required centre-back), protecting indispensable franchise stars by rejecting bids, and strategically transfer-listing players whose contracts run down rather than losing them on a free transfer.',
      },
      {
        area: 'Realistic Transfer Velocity & Promoted Club Influx',
        summary:
          'Calibrated market activity across windows: newly promoted clubs aggressively retool with 10–12 arrivals per season, while established clubs average 6–7 signings, with balanced departures incorporating permanent deals, loans, and free-agent captures.',
      },
      {
        area: 'Google Drive Cloud Sync & Private AppData Backups',
        summary:
          'Direct Google Drive integration providing transparent cloud backup and cross-device restoration to your private Drive AppData folder, with compressed uploads and automatic sync alongside browser-local IndexedDB saves.',
      },
      {
        area: 'International Goals & Expanded Career Shot DNA',
        summary:
          'Full integration of international match statistics and goal classifications into player career profiles, displaying global goal and attempt rates across Headers, Volleys, Curlers, Solo Runs, Free Kicks, Bicycle Kicks, and Tap-Ins.',
      },
      {
        area: 'Calibrated Match Engine & Balanced Home Advantage',
        summary:
          'Rebalanced match simulation physics to eliminate excessive home-win inflation, establishing realistic European football home/away win splits while preserving authentic crowd atmosphere, rivalry tension, and morale momentum.',
      },
      {
        area: '80% IndexedDB Storage Reduction & Stream Compression',
        summary:
          'Native gzip stream compression for season bundles, match databases, and weekly snapshots slashing browser disk usage by 75–85% with zero data loss, paired with automated pruning of stale mid-season snapshots from older years.',
      },
      {
        area: 'Engine Smoothness & Lag Elimination Across Data Hubs',
        summary:
          'Major performance optimizations across Shots DNA, Transfers & Retirements, and the Matches Database with LRU memory caching and accelerated data pipelines for instant browsing.',
      },
    ],
    highlights: [
      {
        area: 'Smart Transfer AI & Star Protection',
        summary:
          'Clubs intelligently manage depth, sell surplus stars for needed roles, and protect franchise players from poaching.',
      },
      {
        area: 'Promoted Influx & High-Velocity Deals',
        summary:
          '10–12 arrivals for newly promoted clubs and 6–7 for established clubs across permanent, loan, and free transfers.',
      },
      {
        area: 'Google Drive Cloud Sync',
        summary:
          'Secure, private cloud backups directly in your Google Drive AppData folder with instant multi-device restore.',
      },
      {
        area: 'International Shot DNA',
        summary:
          'Career goals by type now fully incorporate international appearances, finishes, and shot classification metrics.',
      },
      {
        area: 'Calibrated Home Advantage',
        summary:
          'Realistic match engine physics balancing home/away win probabilities with natural stadium atmosphere.',
      },
      {
        area: 'Ultra-Compact Storage Engine',
        summary:
          'Browser IndexedDB storage footprint reduced by ~80% via native gzip compression and intelligent snapshot pruning.',
      },
    ],
  },
  {
    generation: 'Gen-13',
    title: '13th Generation: Puskas Goal of the Year Award, Advanced Loan System & Expanded Goal Types',
    releasedLabel: 'Completed Milestone',
    isCurrent: false,
    summary:
      'Generation 13 introduces prestigious Puskas Goal of the Year awards recognizing stunning long-range strikes, acrobatic volleys, and solo wonder goals; an advanced club loan system supporting loan fees, wage sharing, and optional/mandatory purchase clauses; and an enriched match engine with expanded goal classifications and detailed commentary text.',
    liveFeatures: [
      {
        area: 'Puskas Goal of the Year Award',
        summary:
          'Prestigious annual global award recognizing the most aesthetically spectacular goals scored across domestic leagues, continental cups, and international matches, persisting winner accolades in player and club histories.',
      },
      {
        area: 'Advanced Loan System & Buy Options',
        summary:
          'Enhanced transfer market loan negotiations featuring loan fees, wage contribution splits, recall clauses, and optional or mandatory permanent purchase clauses for youth development and squad depth.',
      },
      {
        area: 'Expanded Goal Types & Match Commentary Text',
        summary:
          'Richer match engine commentary and goal classification tracking headers, volleys, long-range piledrivers, solo dribbles, and tap-ins across every match highlight and box score.',
      },
    ],
    highlights: [
      {
        area: 'Puskas Goal of the Year',
        summary: 'Annual global recognition for the most stunning goals with persistent career and yearbook trophies.',
      },
      {
        area: 'Advanced Club Loans & Buy Options',
        summary: 'Loan fees, wage splits, and purchase clauses for strategic squad management.',
      },
      {
        area: 'Expanded Goal Classifications',
        summary: 'Detailed goal types and rich match commentary for every scoreline.',
      },
    ],
  },
  {
    generation: 'Gen-12',
    title: '12th Generation: Live 52-Week Simulation, Dynamic Transfer Windows & Living Football Calendar',
    releasedLabel: 'Completed Milestone',
    isCurrent: false,
    summary:
      'Generation 12 fundamentally transforms GCFF Studio from batch year-by-year processing into a living 52-week football universe. Every transfer window, league matchweek, Champions Cup round, international break, weekly cashflow swing, player attribute growth/decline tick, injury recovery, contract-end retirement announcement, mid-season manager sacking, and Ballon d\'Or suspense shift unfolds live week by week—with full week-and-season time travel.',
    liveFeatures: [
      {
        area: 'Week-by-Week Primary Simulation & Fast-Forward Controls',
        summary:
          'Advance one week at a time with Sim Week N or jump cleanly to +4 Weeks, Next Major Event, Summer/Winter Deadline Day, or End of Season—while preserving batch Season Sim as a secondary fast-forward tool.',
      },
      {
        area: 'Live Transfer Windows & Deadline Days',
        summary:
          'Summer (Weeks 1–6) and Winter (Weeks 20–23) windows open and close dynamically with Deadline Day intensity multipliers, immediate mid-season squad integration, and live collapse/fee reporting.',
      },
      {
        area: '52-Week Living Calendar & Live Command Hub',
        summary:
          'Tracks all 30 domestic league matchweeks, Champions Cup & 2nd Champions Cup draws/groups/knockouts, 3 international breaks, CWC, World Cup, Custom Cups, Ceremony Night (Wk 49), and Season Review.',
      },
      {
        area: 'Weekly Attribute Physics, Finance & Contract-End Retirements',
        summary:
          'Player OVR development and decline accumulate fractionally every week, wages/TV/commercial/facility upkeep settle weekly, career-ending injuries trigger immediate retirement, and aging veterans announce contract-end retirements retiring at Week 51.',
      },
      {
        area: 'Mid-Season Manager Pressure, Ballon d\'Or Race & Underperformers',
        summary:
          'Tracks weekly Ballon d\'Or Top 25 contender momentum with ▲/▼ deltas before Week 49 Ceremony Night, monitors club expectations vs table reality (Crisis / Underperforming / Overachieving), and executes live mid-season manager sackings & hires.',
      },
      {
        area: 'Week & Season Time-Travel Snapshots + Season End Rollover',
        summary:
          'Browse any historical week snapshot (< Prev / Next > or Week dropdown), return to Live with one click, or rewind and resume simulation from any earlier week. Week 52 opens a Season End Review modal to launch Season Y+1.',
      },
    ],
    highlights: [
      {
        area: 'Live Week-by-Week Universe',
        summary:
          'Matches, transfers, finances, injuries, and manager confidence all evolve live week by week across a full 52-week calendar.',
      },
      {
        area: 'Ballon d\'Or Suspense & Hot-Seat Watch',
        summary:
          'Follow weekly Top 25 Ballon d\'Or shifts and underperforming clubs fighting off mid-season sackings.',
      },
      {
        area: 'Full Snapshot Time Travel',
        summary:
          'Step back to any saved week or season in IndexedDB and even branch/resume from an earlier week.',
      },
    ],
  },
  {
    generation: 'Gen-11',
    title: '11th Generation: Club Captaincy, U21 Mentorship, Fierce Derbies & Best XI / Golden Boy',
    releasedLabel: 'Completed Milestone',
    isCurrent: false,
    summary:
      'Generation 11 breathes deeper dressing-room authority, heated historic and emerging rivalries, and prestigious seasonal honors into every matchweek: persistent Club Captains & Vice-Captains stabilize big-match composure and penalty shootouts, veteran unit leaders mentor U21 prospects into faster growth, 45+ historic and emergent rivalries ignite matchday atmosphere and ticket demand, and seasonal Best XI (World & Per-League Team of the Season) plus U21 Golden Boy Top 10 honor standout performers across every role.',
    liveFeatures: [
      {
        area: 'Club Captaincy (C) & Vice-Captaincy (VC)',
        summary:
          'Every club elects a persistent Captain and Vice-Captain from leadership, seniority, loyalty, age, workrate, and composure with natural incumbency protection. On-pitch leadership boosts defensive/midfield stability, dampens discipline risk, bolsters penalty shootout composure, and cushions morale drops after defeats.',
      },
      {
        area: 'Active U21 Mentorship Pairs',
        summary:
          'Veteran unit leaders aged 25+ (capped at 3 mentees each) formally mentor U21 club teammates (mentored_by), accelerating development speed by +18%, increasing breakthrough odds (+4%), fast-tracking Composure, Positioning, Vision & Passing growth, and surfacing live morale & development drivers.',
      },
      {
        area: 'Historic Derbies & Dynamic Rivalries Engine',
        summary:
          'Over 45 historic city/classico derbies plus dynamic rivalries forged by tight title races (<= 4 pts), Champions Cup & Second Champions Cup knockouts, and >=$65M marquee intra-league transfers elevate matchday tempo, shot volume, card intensity, morale swings (1.45x), stadium attendance (+8–16%), and gate revenue (+12%).',
      },
      {
        area: 'World Golden Boy (U21 Top 10)',
        summary:
          'Role-balanced annual U21 prestige ranking tracking league tier, match ratings, G+A, clean sheets, saves, club trophies, and international output, persisting winner laurels in season history, career trophy totals, and yearbook headlines.',
      },
      {
        area: 'World & Per-League Team of the Season (Best XI)',
        summary:
          'Computes a role-fair 4-3-3 World Best XI alongside dedicated Best XIs for every active Tier 1 and Tier 2 division, honoring elite goalkeepers, defenders, midfielders, and forwards across all simulated seasons.',
      },
      {
        area: 'Economy v4, Multi-Decade Stability & Debt Ledgers',
        summary:
          'Recalibrated star valuations ($70M–$115M top range) and dynamic transfer-budget caps so wealthy clubs stay competitive without multi-billion hoarding, eliminated Roman-numeral name suffixes across 50-year runs, added lifetime balance extremes & debt/bailout tracking, and exposed full filterable board decision & derby logs.',
      },
      {
        area: 'Studio Quality-of-Life & Scouting Suite',
        summary:
          'Indexes free-agent & retired managers in global keyboard-navigable search, adds Season < / > archive steppers and inline universe renaming, adds Max Value ($M), Shortlisted-only filters, contract/release-clause previews, filtered CSV exports, Overview Season Pulse highlights, and graceful mid-run simulation stopping.',
      },
    ],
    highlights: [
      {
        area: 'Dressing-Room Leadership & Shootout Poise',
        summary:
          'Active Captains and Vice-Captains deliver measurable composure, defensive organization, foul dampening, and knockout penalty poise.',
      },
      {
        area: 'Functional U21 Mentorship Development',
        summary:
          'U21 prospects paired with compatible veteran mentors progress significantly faster with explicit morale and tactical mentorship boosts.',
      },
      {
        area: 'Living Rivalries, Debt Ledgers & Economy v4',
        summary:
          'Every derby tracks persistent W-D-L head-to-head tallies and matchday logs, clubs track lifetime balance extremes/bailouts and full board archives, and transfer budgets stay balanced over 50+ seasons.',
      },
      {
        area: 'Scouting Filters, CSV Exports & Archive Navigation',
        summary:
          'Instant manager/player search with arrow keys, season archive < / > steppers, universe renaming, Max $M scouting, CSV exports, and graceful multi-year simulation stop.',
      },
    ],
  },
  {
    generation: 'Gen-10',
    title: '10th Generation: Fixture Congestion, Stamina & Match Sharpness Engine',
    releasedLabel: 'Completed Milestone',
    isCurrent: false,
    summary:
      'Generation 10 introduces a complete physical fatigue, match sharpness, and fixture congestion engine across all domestic leagues, continental cups, custom tournaments, and international cycles—forcing smart AI squad rotation during dense two-games-a-week schedules while surfacing live physical readiness, rustiness, and injury-risk alerts across the studio UI.',
    liveFeatures: [
      {
        area: 'Persistent Condition (20–100) & Match Sharpness (40–100)',
        summary:
          'Every active player tracks physical condition (default 100, drained per match by minutes/90 × (100 − Stamina × 0.45)) and match sharpness (default 75, +5 starters / +3 subs, decaying -3/round when unused while resting players recover +25 condition).',
      },
      {
        area: 'CPU Rotation & Congestion Lineup Intelligence',
        summary:
          'selectStartingXi and in-match substitution pickers apply condition multipliers (0.65 + 0.35 × condition/100), <60 sharpness penalties, and an active <72% condition rotation weight penalty so AI managers rotate fresher squad depth during midweek cup & international congestion.',
      },
      {
        area: 'In-Match Performance & Injury Probability Scaling',
        summary:
          'Exhausted or rusty players suffer direct unit-rating, goalkeeper, pace, stamina-map, and finishing xG/on-target penalties in simulator.ts and highlights.ts, while attemptInjury scales match injury probability by 1.6x below 70% condition and 2.8x below 50% condition.',
      },
      {
        area: 'Multi-Competition & Weekly Recovery Sync',
        summary:
          'Round-by-round recovery and sharpness decay execute globally across domestic matchweeks, Champions Cup, Second Champions Cup, 192-club Club World Cup, Custom Cups, FIFA World Cup, European Nations League, Allover World League, and 1-Week manual simulations, with clean preseason resets at season rollover.',
      },
      {
        area: 'Player, Club, Pitch, Nation & Database Fitness Telemetry',
        summary:
          'Live color-coded condition bars, sharpness indicators, and paired icon/text warning cues (Rotate <72%, 1.6x Fatigued <70%, 2.8x Exhausted <50%, Rusty <60%) appear in Player Inspector, Tactical Pitch nodes, Club Squad tables, Nation 25-man squads, Database scouting lenses, and the Gen-10 Live Editor.',
      },
    ],
    highlights: [
      {
        area: 'Fixture Congestion Stamina Drain & Rest Recovery',
        summary:
          'Denser multi-match weeks drain match condition proportionally to minutes played and Stamina, while unused bench/squad players recover +25% condition per round.',
      },
      {
        area: 'Match Sharpness Rhythm & Rustiness',
        summary:
          'Regular minutes build sharpness (+5 start / +3 sub up to 100%) while sidelined players drop -3% per round toward the 40% floor, penalizing ratings and finishing below 60%.',
      },
      {
        area: 'AI Manager Squad Rotation (<72% Threshold)',
        summary:
          'Starting XI selection and bench substitution logic automatically balance raw OVR against physical freshness and match sharpness.',
      },
      {
        area: 'Fatigue-Scaled Match Injuries (1.6x / 2.8x)',
        summary:
          'Pushing fatigued (<70%) or exhausted (<50%) players increases matchday injury frequency alongside medical center and Injury Prone modifiers.',
      },
      {
        area: 'Full Studio Fitness UI & Scouting Lenses',
        summary:
          'Squad fitness summaries, sortable Fit/Shp columns, pitch node condition bars, and Fatigued/Exhausted/Unsharp scouting filters across the entire studio.',
      },
    ],
  },
  {
    generation: 'Gen-9',
    title: '9th Generation: Match Engine Realism, 3-Position Instincts & Dynamic Facilities',
    releasedLabel: 'Completed Milestone',
    summary:
      'Generation 9 overhauls the match engine, player development, and club infrastructure: adding 5 functional match-engine attributes (Positioning, Workrate, Off the Ball, Reflexes, and independent Moral), a 3-position Native / Backup / Club-Trained instinct system with decay when neglected, position-aware development & decline curves (zero GK growth for outfielders, delayed GK decline, and accelerated age decline on physical pace/stamina/workrate traits), uncapped technology-obsolescent facilities with upkeep abandonment & deficit downsizing, and a 17-record Misc Awards archive.',
    liveFeatures: [
      {
        area: '5 New Functional Match-Engine Attributes',
        summary:
          'Positioning, Workrate, Off the Ball, Reflexes (GK), and Moral (independent of standard growth curves) now directly govern team strength, shot creation & xG, shot-stopping & penalty shootouts, stamina drain/pressing fouls, disciplinary cards, and match ratings.',
      },
      {
        area: '3-Position System (Native, Backup & Club-Trained) + Instinct Decay',
        summary:
          'Outfielders carry a Native position, a Backup role, and an optional coach-drilled Club-Trained role (including rare ST↔CB tactical conversions). Rarely or never playing in Backup or Club-Trained roles erodes those instincts over time.',
      },
      {
        area: 'Position-Aware Growth, Zero Outfield GK Growth & Targeted Decline',
        summary:
          'Strikers & wingers gain minimal defensive Tackling growth while defenders grow faster defensively; non-GKs never gain Goalkeeping/Reflexes attributes; GKs retain attributes later before declining; and Stamina, Tempo, Pace, Acceleration, Dribbling, and Workrate decline faster with age.',
      },
      {
        area: 'Uncapped Facilities, Tech Obsolescence & Deficit Downsizing',
        summary:
          'Removes artificial 100-point and Tier-5 facility caps. Annual technological progress erodes static facility effectiveness every season, unpaid facilities become Abandoned (0× multiplier until re-funded), and indebted boards actively downsize facilities to cut upkeep.',
      },
      {
        area: 'Misc Awards & All-Time Minor Records Archive (17 Records)',
        summary:
          'Adds the Misc Awards tab in Awards showcasing Oldest player ever, Oldest & Youngest retirees, Most red cards ever, Most Ballon d’Or runner-up finishes, and 12 additional all-time career records.',
      },
      {
        area: 'Season Matchday Superlatives, Dual-Radar Comparator & Dynasties Archive',
        summary:
          'Adds Overview Matchday Superlatives (Giant-Killings, Goal-Fest Thrillers, xG Heists, and Peak Single-Match Ratings), a Dual Overlaid 25-Attribute Player Scout Radar & 3-Position Comparator in H2H Explorer, an 8-Zone Positional Depth Matrix + 5-Season Tech-Drift Runway Forecast in Club Inspector, and a Multi-Season Dynasties & Eras tracker in Records.',
      },
    ],
    highlights: [
      {
        area: 'Functional Match-Engine Attributes & Adjusted Coaches',
        summary:
          'Positioning, Workrate, Off the Ball, Reflexes, and Moral impact live match events and coaching specialties across engine, tactical pitch, inspector, and live/sandbox editors.',
      },
      {
        area: 'Native / Backup / Club-Trained Roles & Decay',
        summary:
          'Lineup selectors prioritize Native → Backup → Club-Trained fit, while annual progression tracks positional appearances and decays neglected secondary instincts.',
      },
      {
        area: 'Position-Weighted Development & Age Curves',
        summary:
          'Strict non-GK goalkeeper attribute lock, positional growth weights, delayed GK aging, and accelerated physical/workrate decline curves.',
      },
      {
        area: 'Perpetual Uncapped Facilities & Upkeep Economy',
        summary:
          'Tech-drift effective ratings, abandonment on missed upkeep, 5-year tech-drift runway projections, and board downsizing safeguards replace static maxed-out clubs.',
      },
      {
        area: 'Matchday Superlatives, Dual-Radar Scouting & Dynasties',
        summary:
          'Extracts Giant-Killings, xG Heists & top ratings in Overview, adds Dual 25-Attribute Player Radars in H2H, 8-Zone Club Depth coverage matrices, and All-Time Club/Nation Dynasties.',
      },
      {
        area: 'Misc Awards Minor Records',
        summary:
          '17 all-time trivia & milestone records tracking longevity, early retirements, discipline, podium near-misses, scoring peaks, and silverware streaks.',
      },
    ],
  },
  {
    generation: 'Gen-8',
    title: '8th Generation: The Facility Update',
    releasedLabel: 'Completed Milestone',
    summary:
      'Completed 8th Generation Facility Update: 0–100 club infrastructure (Academies with club potential ceilings, Scouting networks with ≤82 OVR newcomer caps & strict 4-Generational global limit, Training Complexes, Medical Centers, and demand-driven Stadium Tiers), 5-member Coaching & Medical departments, Smart Board governance with distinct Club Cultures, Dynamic Retirements & Career-Ending Injuries, Tier 2 wage sustainability (Economy v3), 1-Week Simulation, Bookmarks/Shortlists, and high-res league & competition crests.',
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
        area: 'Tier 2 Wage Sustainability (Economy v3) & High-Res Logos',
        summary:
          'Recalibrated Tier 2 player/staff wage scales, relegation wage clauses + parachute solidarity, 1-week simulation, bookmarks/shortlists, and crisp crest & trophy logos across competitions.',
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
