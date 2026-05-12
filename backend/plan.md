# Backend Plan

Use Node.js and Express.js as the custom API layer, with Supabase as the database/auth provider, Prisma as the ORM, and Socket.IO for realtime.

## Step 1: Scaffold Express

- Add `backend/package.json`.
- Add TypeScript config.
- Add `src/server.ts`.
- Add `src/config/supabase.ts`.
- Add `src/config/prisma.ts`.
- Add `src/socket/index.ts`.
- Add `src/middleware/auth.ts`.
- Add route folders under `src/routes`.

## Step 2: Environment

Required backend env variables:

- `PORT`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DATABASE_URL`
- `DIRECT_URL`

Expo app env variables stay separate:

- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_KEY`
- `EXPO_PUBLIC_API_URL`

## Step 3: First APIs

1. `GET /api/health`
2. `GET /api/profile/me`
3. `PUT /api/profile/me`
4. `GET /api/matchmaking/recommendations`
5. `POST /api/matches`
6. `POST /api/matches/:id/join`
7. `POST /api/matches/:id/leave`
8. `POST /api/venue-bookings`
9. `GET /api/chat/conversations`
10. `GET /api/chat/:id/messages`
11. `POST /api/chat/conversation`

## Step 4: Socket.IO Events

1. `join_conversation`
2. `leave_conversation`
3. `send_message`
4. `typing_start`
5. `typing_stop`
6. `mark_read`

## Step 5: Later APIs

1. Match invitations.
2. Notifications.
3. Ratings and reviews.
4. Admin/moderation.
5. External integrations.
