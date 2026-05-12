# Supabase Setup For SportsMatchmakingApp

## 1) Required keys

Client (required):
- EXPO_PUBLIC_SUPABASE_URL
- EXPO_PUBLIC_SUPABASE_KEY (or EXPO_PUBLIC_SUPABASE_ANON_KEY)

Server/admin (optional, only for backend jobs/Edge Functions):
- SUPABASE_SERVICE_ROLE_KEY

## 2) Run database schema

1. Open Supabase dashboard.
2. Go to SQL Editor.
3. Paste and run `frontend/supabase/schema.sql`.

This creates:
- profiles
- matches
- direct_messages
- indexes
- RLS policies

## 3) Auth settings in Supabase

1. Go to Authentication -> Providers.
2. Enable Email provider.
3. Disable email confirmation for local testing (optional) or keep enabled for production.

## 4) What is already wired in app

- Login screen (`frontend/app/index.tsx`) uses Supabase email/password sign in.
- Signup screen (`frontend/app/signup.tsx`) creates auth user and inserts profile row.
- Create Match (`frontend/app/(tabs)/create.tsx`) inserts into `matches`.
- Discover (`frontend/app/(tabs)/discover.tsx`) reads `profiles`.
- Chat list/detail (`frontend/app/(tabs)/chat.tsx`, `frontend/app/chat/[id].tsx`) reads/writes `direct_messages`.
- Profile (`frontend/app/(tabs)/profile.tsx`) reads current profile and hosted matches.
- Home (`frontend/app/(tabs)/home.tsx`) reads upcoming matches.

## 5) Quick sanity checks

1. Sign up a new account.
2. Sign in with that account.
3. Open Create tab and create a match.
4. Open Discover and verify profiles appear.
5. Open Chat and send a message to another user.
6. Open Profile and verify values are loaded.

## 6) Notes

- For chat/discover to feel populated, create at least 2 users.
- If you enforce email confirmation, users must verify email before login.
- Keep service role key out of Expo client code.
