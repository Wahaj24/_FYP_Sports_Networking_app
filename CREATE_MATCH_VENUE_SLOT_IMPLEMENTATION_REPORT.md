# Create Match + Venue Slot — Implementation Report

**Date:** 2026-05-14

---

## ✅ All Verifications Passed

| Check | Result |
|-------|--------|
| `venue_slot_id` column added to `matches` (nullable) | ✅ |
| `venue_booking_id` column added to `matches` (nullable) | ✅ |
| `create_match_with_venue_slot()` RPC created | ✅ |
| Existing 3 matches untouched (`venue_slot_id = NULL`) | ✅ |
| Old `createMatch()` function preserved | ✅ |
| New `create.tsx` written | ✅ |
| New service function `createMatchWithVenueSlot()` added | ✅ |

---

## Changes Made

### DB Migration 1: `add_venue_slot_booking_refs_to_matches`
```sql
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS venue_slot_id    uuid REFERENCES venue_slots(id)    ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS venue_booking_id uuid REFERENCES venue_bookings(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_matches_venue_slot_id    ON matches(venue_slot_id);
CREATE INDEX IF NOT EXISTS idx_matches_venue_booking_id ON matches(venue_booking_id);
```
- Both columns are **nullable** — all 3 existing matches have NULL and are unaffected.

### DB Migration 2: `create_match_with_venue_slot` RPC
Single atomic PL/pgSQL function that:
1. Authenticates user via `auth.uid()`
2. **Locks the slot row** (`SELECT … FOR UPDATE`) — prevents race conditions
3. Checks `status = 'available'` — rejects booked/blocked slots
4. Fetches venue for price + location string
5. Creates `venue_bookings` row (status=confirmed)
6. Sets `venue_slots.status = 'booked'`
7. Creates `matches` row with all fields including venue_slot_id, venue_booking_id
8. Back-fills `venue_bookings.match_id`
9. Inserts host into `match_participants`
10. Returns `{ success, match_id, booking_id, venue_name, location, scheduled_at }`

On any failure → entire transaction rolls back. Double-booking is impossible.

### `services/matches.ts`
- Added `venue_slot_id` and `venue_booking_id` fields to `MatchRow` type
- Added `title` and `description` fields to `MatchRow` type
- Added `CreateMatchWithVenueSlotInput` type
- Added `CreateMatchWithVenueSlotResult` type
- Added `createMatchWithVenueSlot()` function — calls RPC, maps `23505` uniqueness errors to friendly code

**Old `createMatch()` is unchanged.**

### `app/(tabs)/create.tsx` — Full Redesign

New user flow:
1. Enter Match Title (required)
2. Description (optional)
3. Select Sport → triggers venue search
4. Select Match Level
5. Select Venue (filtered by sport, shows name/city/price/sports tags)
6. Select Date (DateTimePicker, minimum = today)
7. Select Available Slot (live grid, Realtime updated)
8. Enter Max Players
9. Review Summary Card
10. Tap **Create Match** → atomic RPC call

Key UX behaviors:
- Venue list clears when sport changes
- Slot grid clears when venue or date changes
- Realtime subscription active while venue+date selected — slot stolen by another user immediately clears selection + shows alert
- Booked/blocked slots shown as grey strikethrough (disabled)
- Create button disabled until all 6 fields are valid
- On success: navigates directly to match detail

---

## What Was NOT Changed

| Item | Status |
|------|--------|
| `createMatch()` in services/matches.ts | ✅ Unchanged |
| `app/match/[id].tsx` join/request/leave flow | ✅ Unchanged |
| `app/venues/` venue browsing | ✅ Unchanged |
| `app/venue-booking/[id].tsx` standalone booking | ✅ Unchanged |
| Vendor dashboard slot management | ✅ Unchanged |
| Discover tab match listing | ✅ Unchanged |
| My Bookings screen | ✅ Will now show match-linked bookings automatically |

---

## How to Test

### Test 1 — Happy Path
1. Login as player → Create tab
2. Enter title → select Football → select level
3. Venue list shows Football venues → pick one
4. Date picker → pick tomorrow
5. Slot grid loads → pick green (available) slot
6. Enter max players = 10
7. Summary card appears → shows venue name, date, time, price
8. Tap **Create Match**
9. **Expected:** "Match Created 🎉" alert → navigate to match detail
10. Match detail shows: correct venue name, time, location
11. My Bookings → new booking appears, status = confirmed
12. Vendor Dashboard → new booking visible for that slot
13. The slot is now greyed out for other users

### Test 2 — Double Booking Prevention
1. Two devices open Create Match on same venue/date
2. Both select the same slot
3. User A taps Create → succeeds
4. User B taps Create → alert: "This slot was just booked. Please choose another slot."
5. User B's slot grid auto-updates: slot turns grey

### Test 3 — Realtime Slot Update
1. User selects venue + date + slot in Create Match
2. Vendor goes to dashboard, blocks that slot
3. User's slot grid immediately turns orange/blocked
4. User's selection is cleared with alert

### Test 4 — Old Match Flow Unchanged
1. Open Discover tab → match cards load (old matches still shown)
2. Open any old match detail → join request flow works normally
3. Existing matches show `venue_slot_id = NULL` — no crashes

### Test 5 — Standalone Venue Booking Unchanged
1. Home → Book Venue → select venue → pick slot → Confirm
2. Works exactly as before

---

## Files Changed Summary

| File | Change |
|------|--------|
| DB: `matches` table | Added `venue_slot_id`, `venue_booking_id` (nullable) |
| DB: RPC | Created `create_match_with_venue_slot()` |
| `services/matches.ts` | Added types + `createMatchWithVenueSlot()` |
| `app/(tabs)/create.tsx` | Full redesign — venue+slot picker, Realtime |
| All other files | No changes |
