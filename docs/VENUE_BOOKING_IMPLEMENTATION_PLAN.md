# Venue Booking System — Implementation Guide

## Demo Credentials

### Demo Vendor Account
| Field    | Value                    |
|----------|--------------------------|
| Email    | `vendor@playpal.demo`    |
| Password | `DemoVendor@2024`        |
| Role     | `vendor`                 |

This account owns **5 venues** in Lahore with pre-seeded slots for the next 7 days.

---

## How to Promote Any Account to Vendor

Go to your Supabase Dashboard → **Table Editor** → `profiles` → find the user row → change `role` from `user` to `vendor`.

Or run this SQL in the Supabase SQL Editor:

```sql
-- Replace the email with the account you want to promote
UPDATE public.profiles
SET role = 'vendor'
WHERE email = 'your-account@email.com';
```

After this, the user will see a **Vendor Dashboard** link in their Profile tab.

---

## Database Schema Summary

### `profiles` (modified)
- `role text DEFAULT 'user'` — values: `user` | `vendor` | `admin`

### `venue_slots`
| Column      | Type      | Notes                               |
|-------------|-----------|-------------------------------------|
| id          | uuid PK   |                                     |
| venue_id    | uuid FK   | → venues.id                         |
| date        | date      | YYYY-MM-DD                          |
| start_time  | time      | e.g. 08:00:00                       |
| end_time    | time      | e.g. 09:00:00                       |
| status      | text      | `available` / `booked` / `blocked`  |
| created_by  | uuid FK   | → profiles.id (vendor who created)  |

**Constraints:** UNIQUE (venue_id, date, start_time)

### `venue_bookings`
| Column          | Type      | Notes                          |
|-----------------|-----------|--------------------------------|
| id              | uuid PK   |                                |
| venue_id        | uuid FK   | → venues.id                    |
| slot_id         | uuid FK   | → venue_slots.id               |
| user_id         | uuid FK   | → profiles.id (booker)         |
| status          | text      | `confirmed` / `cancelled`      |
| total_price     | numeric   | copied from venue.price_per_hr |
| payment_status  | text      | `unpaid` / `paid`              |
| cancelled_at    | timestamptz | set on cancellation           |

**Constraints:** Partial UNIQUE INDEX on slot_id WHERE status != 'cancelled'

---

## RPC Functions

### `book_venue_slot(p_slot_id uuid) → jsonb`
- Locks the slot row with `FOR UPDATE`
- Creates a `venue_bookings` row
- Marks slot as `booked`
- Returns `{success, booking_id, total_price, venue_name, date, start_time, end_time}`

### `cancel_venue_booking(p_booking_id uuid) → jsonb`
- Validates caller is booking owner or venue vendor
- Marks booking as `cancelled`
- Frees slot back to `available`

### `vendor_toggle_slot(p_slot_id, p_action) → jsonb`
- `p_action = 'block'` → marks slot `blocked` (cannot block booked slots)
- `p_action = 'unblock'` → marks slot `available`

---

## Files Created/Modified

### New Files
| File | Purpose |
|------|---------|
| `services/vendorService.ts` | Vendor Supabase functions |
| `app/venues/index.tsx` | Venue list with photos, price, filters |
| `app/venues/[id].tsx` | Venue detail + date strip + slot grid + realtime |
| `app/venue-booking/[id].tsx` | Booking confirmation screen |
| `app/my-bookings.tsx` | User booking history |
| `app/vendor/dashboard.tsx` | Vendor home + stats |
| `app/vendor/manage-slots.tsx` | Block/unblock slots + generate |
| `app/vendor/bookings.tsx` | Vendor bookings list |
| `supabase/migrations/20260514_venue_booking_system.sql` | All migration SQL |

### Modified Files
| File | Change |
|------|--------|
| `services/venues.ts` | Added slot/booking/realtime functions |
| `app/_layout.tsx` | Added 6 new Stack routes |
| `app/(tabs)/home.tsx` | Updated quick actions (Book Venue, My Bookings) |
| `app/(tabs)/profile.tsx` | Added My Bookings + Vendor Dashboard links |

---

## Realtime Flow

```
User opens venue/[id] → subscribes to venue_slots channel
User taps slot → navigates to venue-booking/[id]
User confirms → book_venue_slot RPC fires
  ├─ slot.status = 'booked'  (DB update)
  └─ venue_bookings INSERT
Realtime event fires → all connected clients re-fetch slots
Other users see slot turn red instantly
```

---

## Seeded Demo Data

- **5 venues** owned by demo vendor in Lahore
- **490 slots** seeded (7 days × 5 venues × 14 hours)
- **Status breakdown:** 481 available, 5 booked, 4 blocked
- **Prices:** Rs 1,200–2,500/hour depending on venue
