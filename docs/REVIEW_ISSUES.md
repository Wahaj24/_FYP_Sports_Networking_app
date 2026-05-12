# Review Issues To Fix Later

These are the main issues found during the first code review.

## High Priority

- Fix TypeScript config: `frontend/tsconfig.json` uses `"ignoreDeprecations": "6.0"`, which prevents `npx tsc --noEmit` from running.
- Fix venues empty state: `frontend/app/venues.tsx` uses `ListEmptyState`, but React Native expects `ListEmptyComponent`.
- Review Supabase profile creation after signup. If email confirmation is enabled, inserting into `profiles` immediately after `auth.signUp` may fail because of RLS/session state.
- Avoid destructive schema reruns: `frontend/supabase/schema.sql` drops the `venues` table before recreating it.

## Medium Priority

- Exclude the current user from the chat user list.
- Remove unused `pickingMode` state in `frontend/app/(tabs)/create.tsx`.
- Remove unused `renderSportFilter` in `frontend/app/venues.tsx`.
- Fix the venues filtering hook warning by memoizing or moving `filterVenues`.

## Product Polish

- Replace placeholder/static values on Home where possible with live match, venue, and profile data.
- Make invite-to-match behavior real instead of showing only an alert.
- Keep UI colors and typography consistent across onboarding, auth, tabs, and venues.
- Replace the default Expo README with project-specific FYP documentation.
