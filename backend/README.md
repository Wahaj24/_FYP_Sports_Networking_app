# SportsMatch Backend (Node + Supabase)

This backend adds optional server-side APIs on top of the existing Supabase-first app. It uses the logged-in user's JWT (from the client) to enforce Supabase RLS while keeping business logic on the server.

## Quick start

1. Copy `.env.example` to `.env` and set your Supabase keys.
2. Install dependencies.
3. Run the server.

```bash
npm install
npm run dev
```

The server runs on http://localhost:4000 by default and exposes a health check at `/health`.

## Environment variables

Required:
- `SUPABASE_URL` (or `EXPO_PUBLIC_SUPABASE_URL`)
- `SUPABASE_ANON_KEY` (or `EXPO_PUBLIC_SUPABASE_KEY` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`)

Optional:
- `SUPABASE_SERVICE_ROLE_KEY` (admin tasks)
- `AI_EXPLANATIONS_ENABLED` (default: true)
- `AI_PROVIDER` (`supabase-edge` or `nvidia`)
- `NVIDIA_API_KEY` (when using `AI_PROVIDER=nvidia`)

## API overview

All `/api/*` routes require an `Authorization: Bearer <access_token>` header.

- `GET /health`
- `GET /api/matchmaking/players`
- `GET /api/matchmaking/matches`
- `POST /api/matches`
- `GET /api/matches/upcoming`
- `GET /api/matches/:id`
- `GET /api/matches/:id/participants`
- `POST /api/matches/:id/requests`
- `GET /api/matches/:id/requests`
- `POST /api/matches/:id/requests/:requestId/respond`
- `POST /api/matches/:id/leave`
- `PATCH /api/matches/:id/status`
- `POST /api/matches/:id/invites`
- `GET /api/matches/invites`
- `POST /api/matches/:id/invites/:inviteId/respond`
- `GET /api/matches/stats/dashboard`
- `GET /api/profile/me`
- `PATCH /api/profile/me`
- `GET /api/profiles/discover`
- `GET /api/profiles/discover-scores`
- `GET /api/profile/stats`
- `POST /api/reviews`
- `GET /api/users/:id/reviews`
- `GET /api/notifications`
- `POST /api/notifications/:id/read`
- `POST /api/notifications/read-all`
- `GET /api/venues`
- `GET /api/venues/:id`
- `GET /api/venues/search`
- `GET /api/venues/near`
- `GET /api/venues/popular`
- `GET /api/venues/sports`
- `POST /api/venue-bookings`
- `GET /api/venue-bookings`
- `GET /api/chat/users`
- `GET /api/chat/direct/:otherUserId`
- `POST /api/chat/direct/:otherUserId`
- `GET /api/chat/rooms`
- `GET /api/chat/rooms/:roomId/messages`
- `POST /api/chat/rooms/:roomId/messages`
- `POST /api/chat/conversations/:conversationId/read`
- `POST /api/chat/messages/:messageId/delivered`
- `POST /api/chat/messages/:messageId/seen`

## Notes

- Supabase now requires explicit Data API exposure for tables in new projects. If you create new tables, grant access in the Data API settings and enable RLS.
- This backend uses the user's JWT with the anon key to keep RLS in effect. Admin operations require `SUPABASE_SERVICE_ROLE_KEY`.
