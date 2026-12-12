========================================================================
GCFF STUDIO — 3D HIGHLIGHTS ENGINE ROADMAP (FOR FUTURE DEVELOPERS)
========================================================================

Read readmeFORDEVS.txt first for the core GCFF Studio philosophy.
This document covers the gradual migration from GCFF's 2D Match Highlights
canvas (src/engine/highlights.ts + MatchHighlightsModal.tsx) to an optional,
lightweight, readable 3D Match Highlights viewer built on Three.js.

------------------------------------------------------------------------
1. DESIGN GOALS & REALISM TARGET
------------------------------------------------------------------------
- We are NOT building EA FC, FIFA, Football Manager's full match engine, or
  Roblox-style avatars.
- Target aesthetic: Clean, readable, stylized 3D tabletop-meets-broadcast
  stadium football (think crisp stylized articulated athletes on a 105m x 68m
  mowed pitch, smooth camera work, clear ball arcs, and instant readability
  at 22 players + referee + ball).
- Zero simulation side-effects: The 3D renderer MUST remain a pure visual
  consumer of highlight scripts / frame states. Never mutate StateFile,
  match outcomes, or stats inside 3D code.
- Keep experimental 3D work strictly isolated inside src/testing3d/ and
  TestingView.tsx (the navbar "Testing" tab) until Attempt 5 proves stable.

------------------------------------------------------------------------
2. COMPLETED PROGRESS
------------------------------------------------------------------------

ATTEMPT 1 — ISOLATED SANDBOX FOUNDATION (COMPLETE)
Location:
  - src/components/TestingView.tsx       (isolated WebGL viewport & dock UI)
  - src/testing3d/types.ts               (sandbox modes, model tiers, metrics)
  - src/testing3d/pitchBuilder.ts        (105x68m pitch, goals, ad-boards, lights)
  - src/testing3d/playerModels.ts        (procedural composite player rigs & ball)
  - src/testing3d/drillSimulator.ts      (11v11 + Ref prototype script in 2D coords)

Core Contract Established:
  - Coordinate Contract (`map2dTo3dPitch`):
      x2d in [0..100]   -> worldX in [-52.5 .. +52.5] meters (Home attacks +X)
      y2d in [0..64]    -> worldZ in [-34.0 .. +34.0] meters
      heightMeters      -> worldY >= 0 (meters above turf)
  - Local `.GLB / .GLTF` inspector with auto-grounding & auto-scaling to ~1.88m.
  - Software WebGL detection (`isSoftwareGl`), `afterDraw` fenceSync pacing,
    zero GC vector allocation inside `tick()`, and collapsible bottom dock (`H`).

ATTEMPT 2 — COLLISION, LOCOMOTION, MODELS & STADIUM BOWL (COMPLETE)
Upgrades implemented inside Testing without touching main GCFF simulation:
  1. Zero-Teleport Continuous Drill & Collision Solver (`drillSimulator.ts`):
     - Replaced discontinuous branches and hard loop jumps with C0-continuous
       keyframe tracks (`sampleTrack`) plus a 11.4s..16.0s smooth jog-back reset
       phase so t=16.0s meets t=0.0s seamlessly.
     - Added multi-pass 3D metric circular separation (`resolveDrillCollisions`,
       radius ~0.56m) across all 22 players + referee plus goalpost & perimeter
       containment so actors never phase through each other or goalposts.
     - Finite-difference velocity calculation (`vx, vy, speedMps`) directly on
       the collision-resolved manifold.
  2. Upgraded Shared-Geometry Player Rigs (`playerModels.ts`):
     - Shared BufferGeometries via `SharedActorAssets` (`userData.shared = true`
       guard in disposal) to minimize memory & draw overhead across 23 actors.
     - Upgraded "Articulated Match Pawn" (10-part rig): waist-pivoted upper
       torsoGroup, shoulder yoke, collar/chest trim, neck, brow/face look cue,
       distinct thigh/sock/boot segments, and white keeper gloves for `#1`.
  3. 4-Speed Procedural Locomotion (`Idle`, `Jog`, `Run`, `Sprint`) + Kick:
     - `animatePlayerRig` smoothly blends (`dt` damped) across Idle (<0.45 m/s
       breathing + ball-facing), Jog (0.45..3.4 m/s), Run (3.4..6.2 m/s), and
       Sprint (>6.2 m/s deep forward torso lean + vigorous stride/arm pump).
     - Added an `Auto | Idle | Jog | Run | Sprint` stance selector in Model Lab.
  4. Full 4-Sided Stadium Bowl & Sky Dome (`pitchBuilder.ts`):
     - Replaced dark outer void with a twilight/night gradient sky dome +
       matching `FogExp2`, outer concourse ring, 4-sided tiered seating stands
       with procedural crowd/seat-row texture, cantilevered stadium roofs with
       light strips, 4 corner bowl towers, 4-sided LED ad-boards, and North
       sideline team dugouts.

ATTEMPT 3 — STAT-DRIVEN 3D MATCH ENGINE, FORMATIONS & CODED AI (COMPLETE)
Location:
  - src/testing3d/matchSimulator3d.ts   (stat scheduler, club formations, coded AI)
  - src/components/TestingView.tsx       (match selector, live telemetry board, controls)
  - src/testing3d/playerModels.ts        (GK dives, header jump, celebration, ref card)

What Attempt 3 implements inside Testing (read-only from active save + presets):
  1. Exact Match Stat Reproduction (`MatchEngine3D`):
     - Reads real played `MatchResult` records from `matchesDb` / `thisWeekMatches`
       (or built-in full-stat showcase presets when no world is loaded).
     - Executes exact Goals (`hg`/`ag`), exact Goal Types (`Curler`, `Header`,
       `Penalty`, `Free Kick`, `Long Shot`, `Tap-In`, `Direct Corner`, `Chip`,
       `Volley`, `Bicycle Kick`, `Acrobatic`, `Solo Run`, `Counter`, `Open Play`),
       exact Goalscorers & Assists, GK Saves (`SoT - Goals`), Shots, Big Chances,
       proportional exact `xG`, Key Passes, Fouls, Yellow & Red Cards, Corners,
       Offsides, Possession-calibrated Passes, and live Substitutions.
  2. Club Formations, Tactical Roles & Substitutions:
     - Reads Home/Away `in_possession_formation`, `out_of_possession_formation`,
       `playing_style`, and clash-resolved club colors from `StateFile`.
     - Maps all 11 starters via `resolveFormationSlots` and smoothly switches shapes
       between in-possession and out-of-possession phases.
     - Swaps jersey numbers & attributes in-place on `'S'` substitutions and walks
       `'R'` red-carded players off the pitch cleanly.
  3. Coded Tactical Player AI (No LLM):
     - Evaluates each player's `Pace`, `Passing`, `Vision`, `Dribbling`, `Tempo`,
       and `Off_the_Ball` between scheduled match moments.
     - Ball-carrier AI scores open teammates by distance, defender lane clearance,
       forward progression, and wing-switch potential vs carrying into open grass,
       executing organic passes, through-balls, and lofted switches while full
       circular collision & Pace-capped steering keep movement natural.
  4. Action Animations:
     - Added goalkeeper lateral dive poses (`dive_left` / `dive_right`), aerial
       `jump` on headers/volleys, `celebrate` arms, and referee `card_yellow` /
       `card_red` card raise.

ATTEMPT 4 — FLUID CONTINUOUS MOTION, SET-PIECE WALKUPS & PRESSING AI (COMPLETE)
Upgrades implemented in `src/testing3d/matchSimulator3d.ts` & `TestingView.tsx`:
  1. Zero-Teleport Continuous Physics:
     - Removed all instant coordinate snaps on shots, fouls, cards, corners,
       offsides, goal kicks, and post-goal kickoffs.
     - Ball always travels via dribble carry, turf roll (`moveBallSmoothlyToward`),
       pass flight, or parabolic shot curve; players always steer continuously via
       speed-clamped `(vx, vz) * dt` with circular collision separation.
  2. Real Set-Piece Walk-Ups & Setup Pauses (`SET_PIECE_WALKUP` / `STOPPAGE_FOUL_CARD`):
     - Free kicks, Penalties, Corners, Goal Kicks, and Kickoffs now roll the ball
       to the spot, let the kicker walk/jog up while walls/box players get set,
       pause briefly, and then strike.
     - Fouls & cards pause at the exact foul spot so the referee runs over and
       raises the card before setting the free kick.
  3. 2-Defender Pressing, Tackles, Interceptions & Anti-Ping-Pong Passing:
     - Nearest 2 out-of-possession defenders close the ball carrier & cut forward
       lanes; close tackles and low-pass interceptions trigger natural turnovers.
     - Passing AI penalizes `lastPasserIdx`/`prevPasserIdx` so play circulates
       across wings, midfield, and strikers without repeating loops.
     - Default match speed tuned to natural `1x` with smoothed `dt * 7` yaw turns.

ATTEMPT 5 — CAUSAL FLOW, THROW-INS, ALL 15 GOAL TYPES & EXACT STATS (COMPLETE)
Upgrades implemented across `matchSimulator3d.ts`, `playerModels.ts`, `types.ts`, and `TestingView.tsx`:
  1. Causal Set-Piece Transitions (Zero Random Corners/Freekicks/Goal Kicks):
     - Corners are earned only after an attacking drive/shot deflection behind the
       goal line (`causalCornerDeflect`) before walking to the corner flag.
     - Fouls & Cards trigger on active defender-carrier challenges; Offsides trigger
       on forward through-balls; Goal Kicks follow missed shots.
  2. Post-Goal Kickoffs & Sideline Throw-Ins (`THROW_IN`):
     - Every goal celebration is followed by both teams jogging briskly back into
       their own halves (`~5.5 m/s`), placing the ball at `(0, 0)`, and playing a
       visible kickoff restart.
     - Organic sideline exits trigger `THROW_IN` sequences with a full-team
       corridor shift, two-handed overhead `throw_in` arm animation, and arcing
       overhead delivery (`startH = 1.85m`).
  3. All 15 GoalType Choreographies & Poses:
     - Added `volley`, `bicycle`, `acrobatic`, and `throw_in` rig kinematics in
       `playerModels.ts` (`smoothedBackTilt` + roll + lift).
     - Distinct 3D buildup & ball trajectories for every `GoalType`: `Open Play`,
       `Counter`, `Header` (cross + leap), `Long Shot` (24–30m thunderbolt),
       `Curler` (wide cut-in + swerve), `Near-Post Blast`, `Volley`, `Chip`
       (GK rushes out + 4.35m lob), `Tap-In` (byline cutback), `Free Kick`
       (wall + curl), `Solo Run` (slalom dribble weave), `Acrobatic`,
       `Bicycle Kick`, `Direct Corner`, and `Penalty`.
  4. Full-Team Set-Piece Positioning, Brisk Transitions & Realistic Passing:
     - `getSetPieceTarget` repositions all 22 players for Kickoff, Corner,
       Free Kick (with 3-man wall), Penalty, Goal Kick, and Throw-In.
     - Brisk `5.5–6.4 m/s` jog into set-piece spots with `0.70–1.25s` pauses so
       set pieces never bog down match tempo; ground passes capped `<= 28m`.
  5. Exact Match Stat Fidelity + Stoppage-Time Completion:
     - Removed phantom default corners/offsides/fouls when absent on `MatchResult`,
       aligned `bigChances` and `xg` totals exactly, and ensured `90+` stoppage
       time completes every scheduled match event before blowing Full Time.

------------------------------------------------------------------------
3. REMAINING ROADMAP (ATTEMPT 6 -> ATTEMPT 9)
------------------------------------------------------------------------

ATTEMPT 6 — EXTRA TIME & PENALTY SHOOTOUTS
  Goal: Support full tournament knockout match arcs cleanly in 3D.
  Tasks:
    - Support Extra Time (`90'–120'`) and Penalty Shootout (`pens`) spot-kick
      alternation with sudden-death tracking.

ATTEMPT 7 — CLUB KIT PATTERNS & COMPETITION ATMOSPHERE
  Goal: Make every match visually distinct using real GCFF club & cup data.
  Tasks:
    - Support procedural kit textures (vertical stripes, hoops, diagonal sash,
      solid + sleeves) generated on an offscreen CanvasTexture per match.
    - Color-code perimeter LED ad-boards & stadium banners dynamically for
      Champions Cup, Domestic Cups, World Cup, or Pre-Season Key Friendlies.
    - Add subtle floodlight/sky presets (Daylight, Dusk, Champions Night).

ATTEMPT 8 — BROADCAST CAMERA DIRECTOR & MODAL INTEGRATION
  Goal: Deliver an effortless watchable replay experience inside GCFF Studio.
  Tasks:
    - Smart Auto-Director camera mode:
      * Default high Broadcast sideline angle tracking play smoothly (`damp`)
      * Automatically zooms/cuts closer on `shot` / `corner` / `PENS`
      * Optional brief Goal Cam / Behind-Goal replay angle on goals & Puskás goals
    - Add a clean "2D | 3D (Beta)" mode switcher inside `MatchHighlightsModal.tsx`
      so users can watch any league, cup, World Cup, or Puskás goal in 3D,
      while keeping 2D Canvas as the instant zero-overhead default.

ATTEMPT 9 — PERFORMANCE, AUTO-LOD & OPTIONAL GLB RIG PIPELINE
  Goal: Keep 60fps smooth on laptops/mobile and finalize optional `.glb` path.
  Tasks:
    - Add auto-LOD fallback (switch to Tactical LOD Bust if frame time > 22ms
      or on software WebGL).
    - Optional: If upgrading from procedural pawns to rigged `.glb` athletes later,
      keep a standardized single shared humanoid `.glb` skeleton + AnimationClips
      (`Idle`, `Jog`, `Run`, `Sprint`, `Kick`, `Dive`, `Celebrate`) cloned via
      `SkeletonUtils.clone` with per-club jersey texture swap.

------------------------------------------------------------------------
4. DEVELOPER GUARDRAILS
------------------------------------------------------------------------
1. Always dispose Three.js geometries, materials, textures, and renderers on
   unmount (`TestingView` cleanup pattern).
2. Never put `backdrop-blur` / CSS `backdrop-filter` over an active WebGL canvas.
3. Never create `new THREE.Vector3()` or `new THREE.Matrix4()` inside `tick()`.
4. Test both hardware WebGL and software WebGL pacing (`isSoftwareGl`).
5. Keep all textures 100% procedural (CanvasTexture / DataTexture) unless a
   bundled asset exists cleanly in `public/assets/`.
========================================================================
