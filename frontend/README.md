# Sports Matchmaking & Networking Platform

Final Year Project demo app built with Expo, React Native, Expo Router, and Supabase.

## Demo Scope

This version focuses on the core FYP workflow:

- Email/password authentication and password reset
- Player profile creation and editing
- Rule-based player compatibility scoring
- Match creation, joining, leaving, cancellation, and completion
- Match participant tracking
- Match group chat and direct chat rooms
- Lahore venue discovery and in-app venue booking
- Post-match player ratings and feedback
- Supabase Row Level Security for core tables

Future modules from the full SRS include clubs, coaches, live scores, sports challenges, sponsorships, payments, and advanced AI/ML recommendations.

## Setup

1. Move into the frontend folder:

   ```bash
   cd frontend
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Create `.env.local`:

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=your_supabase_url
   EXPO_PUBLIC_SUPABASE_KEY=your_supabase_anon_key
   EXPO_PUBLIC_API_URL=http://localhost:4000
   ```

4. Run `frontend/supabase/schema.sql` from the project root, or `supabase/schema.sql` from this folder, in the Supabase SQL editor.

5. Start the app:

   ```bash
   npm run web
   ```

## Useful Checks

```bash
npm run lint
npx tsc --noEmit
```

## Main Routes

- `/` login
- `/signup` account creation
- `/(tabs)/home` dashboard
- `/(tabs)/discover` player recommendations and open matches
- `/(tabs)/create` create match
- `/(tabs)/chat` chat rooms and player list
- `/(tabs)/profile` player profile
- `/profile/edit` edit profile
- `/match/[id]` match details, join flow, group chat, ratings
- `/venues` venue list
- `/venues/[id]` venue details and booking
