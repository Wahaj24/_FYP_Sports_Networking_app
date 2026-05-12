# Phase 1 Coding Plan

Source: `../Phase -1 Sports Matchmaking and Social App (1).pdf` and the current Expo/Supabase app.

## Backend Architecture

This project will use Supabase, a custom Node.js/Express.js backend, Prisma, and Socket.IO.

Recommended folder layout:

```text
fyp-clone/
  _FYP_Sports_Networking_app/
  backend/
  Phase -1 Sports Matchmaking and Social App (1).pdf
```

Supabase responsibilities:
- Authentication and user sessions.
- PostgreSQL database.
- Row Level Security policies.
- Storage later if avatar/media uploads are needed.

Node.js/Express.js backend responsibilities:
- Central API layer for app workflows.
- Matchmaking score calculation if we want to hide or standardize the logic.
- Match invitation and notification workflows.
- Venue booking validation and conflict checks.
- Socket.IO chat permissions and realtime events.
- Admin/moderation APIs.
- Future integrations such as payment, live scores, email/SMS, or AI services.

Prisma responsibilities:
- Typed backend database access.
- Schema mapping for Supabase PostgreSQL.
- Backend query consistency as the project grows.

Socket.IO responsibilities:
- Direct chat realtime messages.
- Match group chat realtime messages.
- Typing indicators.
- Unread/read events.

Frontend rule:
- The mobile app can keep simple Supabase reads/writes during development.
- Important workflows should gradually move behind Express routes so the final architecture is clearer for FYP evaluation.
- Express should use Supabase server credentials carefully. Never expose service-role keys in the Expo app.

## Project Goal

Build a mobile Sports Matchmaking and Networking Platform where users can create player profiles, discover compatible players, create or join matches, book venues, chat with players, and rate participants after matches.

## Recommended Build Order

### Module 1: Authentication and Player Profile

Goal: make account creation and profile setup reliable.

Current status:
- Email/password login exists.
- Signup form exists.
- Forgot password exists.
- Profile table and edit screen exist.

Coding tasks:
- Fix signup for Supabase email-confirmation mode.
- Ensure every authenticated user gets a profile row.
- Add Express `/api/profile/me` and `/api/profile/update` routes after the direct Supabase flow is stable.
- Improve profile setup fields: sport, skill level, city, bio, avatar URL, phone.
- Add loading and empty states on profile screens.
- Keep social login as future or optional unless OAuth credentials are ready.

Deliverable:
- A user can sign up, sign in, reset password, edit profile, and see profile stats.

### Module 2: Player Discovery and Matchmaking

Goal: recommend players according to the PDF requirements: sport preference, skill level, location, availability, and ratings.

Current status:
- Discover profiles exists.
- Basic compatibility score exists.

Coding tasks:
- Move compatibility logic into a reusable helper.
- Add Express `/api/matchmaking/recommendations` route for recommendation results.
- Score by sport match, city match, skill level match, rating, and match activity.
- Show compatibility percent clearly on discover cards.
- Add filters for sport, city, and skill level.
- Add direct chat shortcut from each recommended player.

Deliverable:
- A user can browse recommended players with understandable compatibility scores.

### Module 3: Match Creation and Scheduling

Goal: allow users to create public matches and manage the match lifecycle.

Current status:
- Create match screen exists.
- Matches table exists.
- Host is inserted as participant.
- Group chat room is created when a match is created.

Coding tasks:
- Validate match date/time, player count, location, and sport.
- Add Express `/api/matches` routes for create, list, detail, cancel, and complete.
- Let user select a venue from venue list while creating a match.
- Improve match detail page with players, host, venue, and status.
- Add cancel and complete buttons for host.
- Add reschedule support if needed by supervisor.

Deliverable:
- A host can create, view, cancel, and complete a match.

### Module 4: Join Match and Participant Tracking

Goal: support joining/leaving matches and keep participant count correct.

Current status:
- Join and leave service functions exist.
- Participant table exists.

Coding tasks:
- Add Express `/api/matches/:id/join` and `/api/matches/:id/leave` routes.
- Connect join and leave functions fully in the match detail screen.
- Prevent joining full, cancelled, completed, or own-hosted matches.
- Show participant list with role and rating.
- Keep `current_players` and match `status` synced.
- Add invitation status flow after core join/leave is stable.

Deliverable:
- A player can join or leave open matches, and match capacity updates correctly.

### Module 5: Venue Search and Booking

Goal: support venue discovery and simple booking, matching the PDF's venue search and booking use case.

Current status:
- Lahore venue list exists.
- Venue detail screen exists.
- Venue booking service exists.

Coding tasks:
- Add Express `/api/venues`, `/api/venues/:id`, and `/api/venue-bookings` routes.
- Add booking form on venue detail screen.
- Let user choose date, time, duration, and optional linked match.
- Prevent duplicate booking slots.
- Show user's bookings in profile or venues section.
- Add venue filters: sport, rating, city/surface.

Deliverable:
- A user can search venues and create a confirmed venue booking.

### Module 6: In-App Chat

Goal: allow direct player chat and match group chat.

Current status:
- Direct messages and chat rooms exist.
- Chat routes exist.

Coding tasks:
- Add Express `/api/chat/conversations`, `/api/chat/:id/messages`, and `/api/chat/conversation` routes.
- Add Socket.IO events: `join_conversation`, `leave_conversation`, `send_message`, `typing_start`, `typing_stop`, `mark_read`.
- Ensure only users in `conversation_members` can read, join, or send messages.
- Make direct chat creation/opening consistent from discover and profile screens.
- Make group chat accessible from match detail.
- Add message loading, sending, and refresh states.
- Add simple unread/last-message preview if time allows.
- Keep media sharing as future scope.

Deliverable:
- Users can chat one-to-one and inside match groups.

### Module 7: Ratings and Feedback

Goal: allow post-match ratings and feedback after completed matches.

Current status:
- Reviews table exists.
- Review service exists.

Coding tasks:
- Add Express `/api/reviews` route for post-match feedback.
- Show rating form only after a match is completed.
- Let participants rate other accepted participants.
- Prevent duplicate reviews.
- Recalculate displayed average rating from reviews.
- Show review count and average on profile cards.

Deliverable:
- Players can rate teammates/opponents after completed matches.

### Module 8: Notifications and Invitations

Goal: cover the PDF's notification and invitation workflows.

Current status:
- Match invitations table exists.
- No notification table yet.

Coding tasks:
- Add `notifications` table to schema.
- Add Express `/api/notifications` and `/api/invitations` routes.
- Create notifications for invitations, accepted joins, cancellations, and chat activity.
- Add notification screen or notification list on home.
- Add invitation accept/decline UI.

Deliverable:
- Users can receive and respond to match invitations and important match updates.

### Module 9: FYP Future Modules

Goal: show PDF features that are large but not essential for the Phase 1 working demo.

Future modules:
- Clubs and academy browsing.
- Coach and mentor listings.
- Live score tracking.
- Sports challenges.
- Sponsorship and career opportunities.
- Admin/moderation dashboard.

Recommended handling:
- Add database placeholders and simple read-only screens only if the supervisor requires them.
- Present them as future enhancements in documentation if time is limited.

## Development Checklist

1. Finish foundation: Express, TypeScript, Prisma, env validation, logging, error handling, Socket.IO shell.
2. Finish Module 1 auth/profile reliability.
3. Finish Module 2 matchmaking score and filters.
4. Finish Module 3 match create/detail lifecycle.
5. Finish Module 4 join/leave and participant tracking.
6. Finish Module 5 venue booking.
7. Finish Module 6 direct and group chat with Socket.IO.
8. Add Module 8 notifications/invitations.
9. Finish Module 7 ratings and feedback.
10. Add future modules only after the core demo works.

## Testing Checklist

- Run `npm run lint`.
- Run `npx tsc --noEmit`.
- Test signup, login, logout, and password reset.
- Test profile edit and profile persistence.
- Test creating a match as host.
- Test joining and leaving match as another user.
- Test venue booking duplicate prevention.
- Test direct chat and group chat.
- Test completing a match and adding reviews.

## Best Demo Flow

1. User A signs up and completes profile.
2. User B signs up with same sport/city.
3. User A sees User B in Discover with compatibility score.
4. User A creates a match and selects a Lahore venue.
5. User B joins the match.
6. Both users use match group chat.
7. Host completes the match.
8. Users rate each other.
9. Profile rating and match stats update.
