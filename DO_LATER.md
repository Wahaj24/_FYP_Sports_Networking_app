# TODO — Do Later (Matchmaking & Auth Setup)

> **Last updated:** 2026-05-13  
> **Status:** Auth enhancements, match title/desc, and invite flows code complete. Awaiting Supabase access for live testing and schema migrations.

---

## ✅ Already Done (No Action Needed)
- [x] Matchmaking scoring algorithm (rule-based)
- [x] AI-enhanced explanations (NVIDIA/Gemini/Groq)
- [x] Pending join flow (request → accept/reject)
- [x] Find Players screen
- [x] Discover Matches screen
- [x] Match detail with host request management
- [x] Local algorithm test passed (`npx tsx src/test-matchmaking.ts`)
- [x] Email/Password auth improvements & clean UI errors
- [x] Google Login UI and Profile Onboarding redirect
- [x] Match creation UI updated with Title & Description
- [x] Host-initiated Invite Players flow (frontend + backend)
- [x] Notifications screen handles both pending requests and incoming invites

---

## 🔧 Step 1: Add Supabase Service Role Key

**When:** When you have Supabase dashboard access  
**Where:** `backend/.env`  
**How:**
1. Go to: https://supabase.com/dashboard → Your project → **Settings → API**
2. Copy the **service_role** key (the secret one, NOT anon/public)
3. Paste in `backend/.env`:
```env
SUPABASE_SERVICE_ROLE_KEY=eyJhbGciOi...your_real_key_here
```

---

## 🗃️ Step 2: Apply Database Schema Migrations

**When:** After Step 1, before testing the new features!  
**File to use:** `backend/add_match_fields.sql`  
**How:**
1. Go to Supabase Dashboard → **SQL Editor** → New Query
2. Copy-paste everything from `backend/add_match_fields.sql`
3. Click **Run**
4. Verify: your `matches` table should now have `title` and `description` text columns.

---

## 🗃️ Step 3: Seed Test Data into Supabase

**When:** After Steps 1 and 2  
**File to use:** `backend/seed_test_data.sql`  
**How:**
1. Go to Supabase Dashboard → **SQL Editor** → New Query
2. Copy-paste everything from `backend/seed_test_data.sql`
3. Click **Run**
4. Verify: you should see 15 profiles and 5 matches in the results

**What it creates:**
- 15 test profiles (Lahore: 8, Karachi: 3, Islamabad: 4)
- 5 open matches (Cricket, Football, Badminton, Basketball)
- All with varied sports, skill levels, ratings

---

## 🧪 Step 4: Test Live App

**When:** After Steps 1, 2 + 3  
**How:**
1. Start backend: `cd backend && npm run dev`
2. Start frontend: `cd frontend && npx expo start`
3. **Test Signup:** Create an account, verify the password strength rules work, and that the onboarding flow collects your sport/skill/city.
4. **Test Match Creation:** Create a match and verify the new Title and Description fields save correctly.
5. **Test Invites:** Open a match you host, tap "Invite Players", and invite a recommended player.
6. Navigate to **Discover tab → Find Players** → see ranked players
7. Navigate to **Discover tab → Discover Matches** → see ranked matches
8. Check the header badge:
   - **Green "AI · nvidia"** = AI explanations active
   - **Gray "Rule-based"** = AI off, using template text

---

## 🤝 Step 5: Test Join Request Flow

**When:** After Step 4  
**How:**
1. Log in as **User A** → Create a match
2. Log in as **User B** → Find the match → Tap **"Request to Join"**
3. Verify: User B sees yellow "pending" banner
4. Log in as **User A** → Open the match → See pending request card
5. Tap ✅ Accept or ❌ Reject
6. Verify: Player count updates, User B can see updated status

---

## 🤖 Step 6: AI Provider Setup (Optional)

AI explanations **auto-enable** if any AI key exists in `backend/.env`.  
Your NVIDIA key is already configured, so AI is active by default.

**To switch providers:**
```env
# Option A: NVIDIA (current — already set up)
AI_PROVIDER=nvidia
NVIDIA_API_KEY=nvapi-...

# Option B: Gemini
AI_PROVIDER=gemini
GEMINI_API_KEY=your_gemini_key

# Option C: Groq
AI_PROVIDER=groq
GROQ_API_KEY=your_groq_key

# To force disable AI explanations:
AI_EXPLANATIONS_ENABLED=false
```

---

## 🧹 Files to REMOVE After Testing

These are **test-only files** and **temporary setup scripts** — delete them before production/submission:

| File | Why remove |
|------|-----------|
| `backend/src/test-matchmaking.ts` | Local test script, not needed in production |
| `backend/seed_test_data.sql` | Seed data script, only needed once |
| `backend/add_match_fields.sql` | Migration script, once it's run on Supabase, it's done |
| `update_google.js` | Temporary JS script used by AI to apply code edits |
| `update_layout.js` | Temporary JS script used by AI to apply code edits |
| `update_signup_sport.js` | Temporary JS script used by AI to apply code edits |
| `update_signup.js` | Temporary JS script used by AI to apply code edits |
| `update_matches_route.js` | Temporary JS script used by AI to apply code edits |
| `update_match_service.js` | Temporary JS script used by AI to apply code edits |
| `update_match_detail.js` | Temporary JS script used by AI to apply code edits |
| `update_notifications.js` | Temporary JS script used by AI to apply code edits |
| `add_invite_routes.js` | Temporary JS script used by AI to apply code edits |
| `add_invite_service.js` | Temporary JS script used by AI to apply code edits |

**Commands to delete:**
```powershell
Remove-Item "backend\src\test-matchmaking.ts"
Remove-Item "backend\seed_test_data.sql"
Remove-Item update_*.js
Remove-Item add_invite_*.js
```

**Also clean up test data from Supabase** (run in SQL Editor):
```sql
-- Remove test profiles
DELETE FROM profiles WHERE id LIKE '11111111-%';

-- Remove test matches and participants
DELETE FROM match_participants WHERE match_id LIKE '22222222-%';
DELETE FROM matches WHERE id LIKE '22222222-%';
```

---

## 📁 Files to KEEP (Production Code)

### Backend
| File | Purpose |
|------|---------|
| `backend/src/services/aiService.ts` | Reusable AI text generation |
| `backend/src/services/matchmakingService.ts` | Scoring algorithm + AI explanations |
| `backend/src/routes/matchmaking.ts` | Player + match recommendation API |
| `backend/src/routes/matches.ts` | Match CRUD + pending join flow + invites + cancel match |

### Frontend
| File | Purpose |
|------|---------|
| `frontend/services/matchmakingService.ts` | API client for recommendations |
| `frontend/services/matchService.ts` | API client for join requests |
| `frontend/services/matches.ts` | API client updated with invite functions |
| `frontend/app/index.tsx` | Login screen with validation & Google button |
| `frontend/app/signup.tsx` | Signup screen with password validation & Google button |
| `frontend/app/onboarding.tsx` | New screen for Google OAuth users missing profile data |
| `frontend/app/(tabs)/_layout.tsx` | Enforces profile completion redirect |
| `frontend/app/(tabs)/create.tsx` | Match creation form with Title & Description |
| `frontend/app/matchmaking/_layout.tsx` | Stack navigator |
| `frontend/app/matchmaking/find-players.tsx` | Find Players screen |
| `frontend/app/matchmaking/discover-matches.tsx` | Discover Matches screen |
| `frontend/app/match/[id].tsx` | Match detail screen with Invite Players host functionality |
| `frontend/app/(tabs)/discover.tsx` | Discover tab with navigation cards |
| `frontend/app/(tabs)/home.tsx` | Home with notification bell + Match Activity action |
| `frontend/app/(tabs)/profile.tsx` | Profile with quick links to new screens |
| `frontend/app/notifications.tsx` | Displays pending join requests and incoming invites |
| `frontend/app/match-activity.tsx` | Match history with stats & filters |

---

## 🚀 Future Roadmap

- [ ] Facebook Login (Planned for later)
- [ ] Push notifications for invites and join requests (Expo push tokens)
- [ ] Distance-based scoring for matchmaking (add lat/lng to profiles via migration)
- [ ] Availability / preferred time overlap matching
- [ ] Review/rating integration with matchmaking score
