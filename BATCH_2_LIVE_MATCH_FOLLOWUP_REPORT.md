# Batch 2 Follow-Up: Match Detail & Live Match Status Fixes

## 1. Match Detail Loading Optimization
**Exact Cause of Slowness:**
The `load()` function in `app/match/[id].tsx` was executing several database queries sequentially (a waterfall pattern). It first waited for `getMatchById` and `getMatchParticipants` to finish, then ran a conditional query to get the user's participation status, and finally ran another query to fetch pending requests if the user was the host. This meant paying the latency penalty 3 separate times on every screen load.

**Fix:**
All network calls inside `load()` were refactored to run simultaneously using `Promise.all()`. We fire off the participation status and pending request queries in parallel with the main match details, ensuring the screen loads in a single network round-trip.

## 2. Start Match Database Constraint Error
**Exact Cause of Status Constraint Error:**
When attempting to start a match, the app updates the `status` column to `'live'`. However, the PostgreSQL table had a strict check constraint (`matches_status_check`) inherited from earlier versions of the app that only allowed these specific values: `'open', 'full', 'cancelled', 'completed'`. Because `'live'` was missing from this list, the database rejected the update with error code `23514`.

**Allowed Statuses Before:**
`'open', 'full', 'cancelled', 'completed'`

**Allowed Statuses After (Fix Applied via MCP):**
`'open', 'full', 'upcoming', 'live', 'cancelled', 'completed'`

**Migrations Created:**
- `supabase/migrations/20260522_fix_matches_status_constraint.sql` was created to track this change in the codebase permanently.

## 3. Realtime Participant Updates
**How Participants See Match is Live:**
The `app/match/[id].tsx` screen now implements `subscribeToLiveMatch(id, callback)`, fully utilizing the existing Supabase Realtime socket. 
- When the host clicks "Start Match", the database updates the status to `'live'`.
- Realtime pushes this update instantly to all connected clients.
- The participant's screen re-renders, immediately hiding the "Track Match" button and displaying the red "🔴 Watch Live" button without needing to refresh.

## 4. Live Score UI & Debug Logs Cleanup
- **Live Score UI**: The confusing "HOME vs AWAY" labels on the scoreboard were replaced with a cleaner "TEAM A" and "TEAM B", and the win messages were updated accordingly (e.g., "🏆 Team A Wins").
- **Debug Logs**: The noisy `[discover-matches]` count logs inside `services/matches.ts` were wrapped in an `if (__DEV__)` condition, ensuring they remain hidden in production while keeping the terminal clean.

## Files Changed
- `app/match/[id].tsx`
- `app/live-match/[id].tsx`
- `services/matches.ts`
- `supabase/migrations/20260522_fix_matches_status_constraint.sql`

## How to Test
1. **Fast Loading**: Tap on any existing match from the Home tab. The Match Detail screen should render almost instantly.
2. **Realtime State**: Open the Match Detail screen on a participant's device (or a second simulator). On the host device, open the match and click **Start Match**.
3. **Instant UI Swap**: Watch the participant's device instantly transition from the green "🎮 Track Match" button to the red "🔴 Watch Live" button via Realtime sync.
4. **Clean Score UI**: Enter the Live Match and note the new "TEAM A vs TEAM B" scoreboard presentation.
