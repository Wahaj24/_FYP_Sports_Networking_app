# TODO — Do Later

> **Last updated:** 2026-05-13
> **Status:** Express backend scaffold complete, env wired, repo pushed to `alibutt6060/PlayPal`. Local servers verified (backend `:4000`, frontend `:8081`).

---

## ✅ Already Done

### Core features
- [x] Matchmaking scoring algorithm (rule-based)
- [x] AI-enhanced explanations (NVIDIA / Gemini / Groq) via Supabase Edge Function
- [x] Pending join flow (request → accept/reject)
- [x] Find Players screen
- [x] Discover Matches screen
- [x] Match detail with host request management
- [x] Email/Password auth + Google OAuth + onboarding redirect
- [x] Match creation with Title & Description fields
- [x] Host-initiated Invite Players flow
- [x] Notifications screen (join requests + invites)

### Infrastructure (this session)
- [x] **Node/Express backend** scaffolded under `backend/`
  - Routes: `matchmaking`, `matches`, `profiles`, `chat`, `notifications`, `reviews`, `venues`
  - JWT pass-through middleware (RLS enforced via user's Supabase token)
  - Service-role client available for privileged ops
  - AI proxy at `/api/ai-assistant` (Supabase Edge fallback)
- [x] **Frontend API client** (`services/apiClient.ts`) — services use the backend when `EXPO_PUBLIC_API_URL` is set, else fall back to Supabase directly
- [x] **Environment files** committed:
  - `.env.local` (frontend) — `EXPO_PUBLIC_API_URL=http://localhost:4000`
  - `backend/.env` — Supabase URL + anon JWT + service-role JWT populated
- [x] Lint errors cleared (0 errors, 2 harmless unused-state warnings remain)
- [x] Pushed to `https://github.com/alibutt6060/PlayPal` (main branch)

---

## ⚠️ Security Follow-up (Do Soon)

- [ ] **Rotate Supabase keys** — the service-role key is now public in the PlayPal repo.
  - Supabase Dashboard → Settings → API → Reset `service_role` secret
  - Update `backend/.env` locally with the new key
  - Decide whether to keep `.env` files committed going forward (currently force-included)

---

## 🗃️ Database / Supabase

- [ ] Verify all migrations in `supabase/migrations/` have been applied to the project:
  - `add_match_fields.sql`
  - `add_preferred_times.sql`
  - `add_profile_coords.sql`
  - `chat_schema.sql`
- [ ] Enable Realtime on `messages` and `chat_room_members` tables (see `docs/SUPABASE_REALTIME_CHAT_SETUP.sql`)
- [ ] (Optional) Seed test data — no seed file currently in repo; build one if doing multi-user testing

---

## 🧪 End-to-End Test Checklist

Start both servers:
```powershell
npm --prefix backend run dev    # http://localhost:4000
npm run web                     # http://localhost:8081
```

Then exercise:
1. Signup → onboarding (sport / skill / city / location)
2. Match creation with title + description
3. Discover tab → Find Players (ranked list, AI badge visible)
4. Discover tab → Discover Matches (ranked list)
5. Request to join → host accepts/rejects from notifications
6. Host invites a recommended player → invitee accepts
7. Chat room real-time messaging
8. Review submission after match completion

---

## 🤖 AI Provider Setup

Already wired via Supabase Edge Function (`supabase/functions/ai-assistant/index.ts`).
To switch providers, edit `backend/.env`:

```env
AI_EXPLANATIONS_ENABLED=true
AI_PROVIDER=supabase-edge   # or: nvidia | gemini | groq
NVIDIA_API_KEY=
GEMINI_API_KEY=
GROQ_API_KEY=
```

Set `AI_EXPLANATIONS_ENABLED=false` to force template-only output.

---

## 🚀 Future Roadmap

- [ ] Facebook Login
- [ ] Expo push notifications for invites + join requests
- [ ] Distance-based scoring (lat/lng columns already in profiles via `add_profile_coords.sql`)
- [ ] Availability / preferred-time overlap matching (column added via `add_preferred_times.sql` — wire into scorer)
- [ ] Review/rating integration with matchmaking score
- [ ] Move client-side matchmaking SQL aggregation fully to backend (currently dual-path with Supabase fallback)
- [ ] Add backend tests (smoke script exists at `backend/scripts/smoke.mjs` — expand to per-route)
