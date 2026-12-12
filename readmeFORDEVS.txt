========================================================================
GCFF STUDIO (GLOBAL CHAMPIONS & FOOTBALL FEDERATION) - CORE MOTIVE & ARCHITECTURE
========================================================================

IMPORTANT FOR FUTURE DEVELOPERS:
Read this document carefully before making any architectural or gameplay changes to this codebase. Misunderstanding the core motive of GCFF Studio will result in breaking the application's core design philosophy.

------------------------------------------------------------------------
1. CORE MOTIVE: WHAT GCFF IS NOT (AND WHAT IT IS)
------------------------------------------------------------------------
- GCFF Studio is NOT a Club Manager Simulator (such as Football Manager or FIFA Career Mode where the user acts as an active manager/coach).
- The user does NOT micromanage clubs, initiate manual training schedules, manually assign position conversion drills, select player trait training, or act as a club executive.
- GCFF Studio IS an automated, rich historical Football Universe Simulator / Sandbox Observer Engine. 
- All club decisions, player development, trait mastery, training progress, tactical shifts, loan deals, and career progressions happen AUTOMATICALLY in the background via automated club AI and simulation engines as the weekly/seasonal clock advances.

------------------------------------------------------------------------
2. KEY PHILOSOPHIES & DESIGN RULES
------------------------------------------------------------------------
1. AUTONOMOUS BACKGROUND SIMULATION:
   - Clubs and players evolve organically through weekly/seasonal simulations driven by AI logic, facility tiers, and manager blueprints.
   - Do not add manual user-action buttons or forms that force the user to "manage" a club's training complex or player drills.

2. UNIVERSE OBSERVATION & DISCOVERY:
   - The user's role is to explore, inspect, and track a living football world across decades.
   - Features should focus on rich data visibility, historical records, player loan tracking, calendar week stamping (Wk X), rare iconic goal folklore, and awards (like the FIFA Puskás Award).

3. NO AI CHATS OR ASSISTANTS:
   - Do not add conversational AI chat panels, "Ask AI" buttons, or generic chatbot wrappers.
   - AI is strictly restricted to minor backend folklore enhancement tasks (e.g., generating narrative documentation for legendary historical goals and hattricks via GEMINI_API_KEY).

4. FULL FUNCTIONALITY & PERSISTENCE:
   - Everything in the simulation must be fully functional and persistent across sessions (using storage/db and Firestore where applicable).
   - Avoid placeholder buttons or dead UI links.
