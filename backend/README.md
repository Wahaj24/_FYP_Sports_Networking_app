# Backend Work Area

This folder is reserved for the custom Node.js/Express.js backend.

## Architecture

The project will use:

- Supabase for authentication, PostgreSQL database, RLS, and storage/realtime if needed.
- Express.js for custom API workflows, validation, matchmaking logic, invitations, notifications, admin tools, and future integrations.
- Prisma for typed database access to Supabase PostgreSQL.
- Socket.IO for realtime direct chat and match group chat.

## Planned API Modules

- `auth` session verification helpers using Supabase JWTs.
- `profiles` profile read/update workflows.
- `matchmaking` compatibility recommendations.
- `matches` create, list, detail, join, leave, cancel, complete.
- `venues` venue list/detail/search.
- `bookings` venue booking and conflict validation.
- `chat` optional custom chat APIs.
- `reviews` post-match rating and feedback.
- `notifications` invitation and activity notifications.
- `socket` realtime chat, typing, unread/read events.

## Security Rule

Keep Supabase service-role keys only in this backend. Never place service-role keys inside the Expo mobile app.

## Commands

```bash
npm run dev
npm run build
npm run typecheck
npm run prisma:generate
```

## Current Foundation Status

- Express is running through TypeScript.
- Socket.IO is attached to the HTTP server.
- Prisma schema and client generation are configured.
- Environment variables are validated at startup.
- Supabase config is loaded only when protected database routes need it.
- Shared 404 and error handlers are in place.
