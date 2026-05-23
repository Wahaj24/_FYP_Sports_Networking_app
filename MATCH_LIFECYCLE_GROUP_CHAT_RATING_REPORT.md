# Match Lifecycle, Group Chat, and Rating Fix Report

## Current Schema Gaps
After inspecting the database via MCP tools, the `matches` table is missing the `cancel_reason` column.
The other tables `chat_rooms` and `reviews` are properly configured.

## Migrations Needed
1. A new migration file (`20260522_add_cancel_reason_to_matches.sql`) will be created to:
   - Add `cancel_reason` (text) to `matches`.

## Files to be Changed
- `app/match/[id].tsx` (Match detail screen)
- `app/live-match/[id].tsx` (Live match screen)
- `services/liveMatch.ts` (Match lifecycle state updates)
- `services/matches.ts` (Match query adjustments if needed)
- `supabase/migrations/20260522_add_cancel_reason_to_matches.sql` (New Migration)

## Final Match Status Flow
1. **Upcoming/Open**: The match hasn't started yet.
   - Host sees: `Start Match`, `Invite Players`, `Create/Open Group Chat`, `Cancel Match`.
   - Participants see: `Waiting for Host`, `Open Group Chat` (if exists).
2. **Live**: The host clicks "Start Match".
   - Status transitions to `live`.
   - Real-time pushes update to participants.
   - Host sees: Scoreboard controls, `End Match`.
   - Participants see: Live Scoreboard, `Watch Live`.
3. **Completed**: The host clicks "End Match".
   - Status transitions to `completed`.
   - Users see: Match Summary, `Rate Players`.
4. **Cancelled**: The host clicks "Cancel Match" before starting.
   - Host provides a `cancel_reason`.
   - Status transitions to `cancelled`.
   - Venue booking (if any) is safely updated/handled.

## Group Chat Behavior
- **Optional**: Created on-demand by the host.
- **Button Logic**: 
  - Host (No Group): "Create Group Chat". 
  - Group Exists: "Open Group Chat" for all participants.
  - Participants (No Group): Hidden or Disabled.
- **Auto-Join**: 
  - Upon creation, the host and all currently accepted participants are added.
  - When a new request is accepted, they will be auto-added if a group chat exists.

## Cancel Reason Behavior
- Host must input a reason when cancelling.
- Reason is stored in `cancel_reason` and shown to participants if the status is `cancelled`.

## Rating Behavior
- The "Rate Players" button is only visible when the match `status === 'completed'`.
- Supports 1 to 5 stars + optional comment.
- Filters out the current user (you cannot rate yourself).

## How to Test
**As Host:**
1. Create a match.
2. Verify you see "Create Group Chat" and "Start Match".
3. Cancel the match to test the reason prompt, OR start the match to test the transition to "live".
4. Update the score while live.
5. End the match and rate players.

**As Participant:**
1. Join an open match.
2. Verify you see "Waiting for Host".
3. Once the host starts it, verify the button changes instantly to "Watch Live".
4. Watch the score update in real time.
5. Once ended, verify you can rate players.
