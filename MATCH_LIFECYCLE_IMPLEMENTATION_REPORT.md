# Match Lifecycle, Group Chat, and Rating Implementation Report

## Summary of Changes

### Database
- **Migration Applied:** Added `cancel_reason` (text) to the `matches` table.

### Match Lifecycle & UI Cleanup (`app/match/[id].tsx`)
- **Group Chat Button:** Replaced with a contextual button. If you are the host, it says "Create Group Chat" (if none exists) or "Open Group Chat". If you are a participant and no group chat exists, the button is hidden.
- **Track Match Button:** Fully replaced. 
  - Hosts see "Start Match" when the match is upcoming.
  - Participants see "Waiting for Host" (passive/grey) when the match is upcoming.
  - Switches to "Watch Live" when the match begins, and "View Summary" when completed.
- **Action Buttons Removed:** The confusing "Complete" button was completely removed from the Match Detail screen. Matches should only be completed via the "End Match" button in the Live Match view.
- **Cancel Match Flow:** Pressing Cancel now prompts the host to enter a mandatory cancellation reason. The match status updates to `cancelled` and the reason is recorded in the new DB column.

### Group Chat Auto-Join Logic (`services/matches.ts` & `app/match/[id].tsx`)
- When the host clicks "Create Group Chat", the app immediately creates the `chat_room` and mass-inserts all currently accepted participants as `chat_room_members`.
- When a new player requests to join and the host clicks "Accept" (`respondToJoinRequest`), the system now checks if a group chat exists for that match and automatically inserts the new player into it.

### Live Match Graceful Failures (`app/live-match/[id].tsx`)
- **Start Match:** If a host taps Start twice or the local UI gets stale, the database rejection `"Match is already live"` is silently caught, triggering a soft UI reload rather than an ugly red warning.
- **Score Update:** If the database rejects a score increment because the match isn't live (e.g. host ended on another device), the UI catches `"Match is not live"` and gracefully resyncs the screen instead of showing a raw error.
- **Pre-match State:** Participants visiting the Live Match screen before the start time clearly see "Waiting for the host to start the match."

### Rating System
- "Rate Players" is safely gated behind `match.status === 'completed'`. You cannot rate before the match is finished.

## Files Changed
1. `supabase/migrations/20260522_add_cancel_reason_to_matches.sql` (Created & Applied)
2. `services/matches.ts` (MatchRow type, `respondToJoinRequest` auto-join, `updateMatchStatus` cancelReason payload)
3. `app/match/[id].tsx` (Context-aware buttons, Group Chat creation, Cancellation Prompt, removed Complete button)
4. `app/live-match/[id].tsx` (Graceful sync on stale Start/Score errors)

## How to Test

**As Host:**
1. Create a Match.
2. In Match Details, observe "Create Group Chat", "Start Match", and "Cancel Match".
3. Tap "Cancel Match". Verify it asks for a reason and requires input.
4. Or, tap "Create Group Chat". Notice you are pushed to the chat room. Return and observe the button now says "Open Group Chat".
5. Accept a pending player request. They will automatically be added to your group chat behind the scenes.
6. Tap "Start Match". The match becomes live.
7. Manage the live scoreboard, then tap "End Match". Observe that the Rate Players UI becomes available.

**As Participant:**
1. Join an upcoming match.
2. Before the host creates a chat, verify there is no "Group Chat" button.
3. Observe the passive "Waiting for Host" button.
4. When the host starts the match, see the button flip to "Watch Live" instantly via Realtime.
5. Watch the host update scores live.
6. When the match ends, verify you can view the summary and leave a 1-5 star rating.
