# FYP Scope Notes

Source reviewed: `../Phase -1 Sports Matchmaking and Social App (1).pdf`

## Project Idea

The project is a mobile-based Sports Matchmaking & Networking Platform. Its goal is to help people regularly participate in sports by connecting players based on sport preference, skill level, location, and availability.

The documentation frames the problem as:

- People want to play sports but struggle to find suitable players, teams, venues, and schedules.
- Existing coordination through friends, WhatsApp/social groups, or informal messaging is unreliable.
- Poor coordination causes unbalanced matches, cancellations, low motivation, and reduced sports participation.
- The app should support physical fitness, mental well-being, and stronger sports community interaction.

## Main Objectives

- Build a user-friendly mobile app for finding compatible sports partners.
- Recommend players and matches using skill level, location, availability, and preferences.
- Support match creation, joining, scheduling, and coordination.
- Provide in-app communication and notifications.
- Help users discover venues.
- Support ratings, feedback, and player profiles.
- Leave room for clubs, academies, coaches, live scores, sports challenges, sponsorships, and career opportunities.

## Core Functional Requirements

- User registration and login
- Profile management
- AI-based matchmaking
- Match scheduling
- Venue search and booking
- In-app chat and notifications
- Rating and feedback system
- Club and academy integration
- Coach and mentor listings
- Live score tracking
- Sports challenges and feedback
- Sponsorship and career opportunities

## Key Use Cases From The Documentation

- Create account with name, email, password, sport preferences, skill level, and location.
- Login, logout, forgot password, and optional social login.
- View and update profile, including match history, ratings, sports, location, and skill level.
- Get AI-based player recommendations with compatibility scores.
- Create public or private matches with sport, date/time, location, players needed, and skill level.
- Join available matches or accept direct invitations.
- Cancel or reschedule matches and notify participants.
- Search venues by location, sport type, amenities, availability, price, distance, and rating.
- Book venues with availability and optional payment flow.
- Send in-app chat messages, including group chat and media sharing in later versions.
- Rate players after completed matches.
- Browse and join clubs.
- Browse and book coaches or mentors.

## Current App Alignment

Already started in code:

- Email/password auth with Supabase
- Profile storage
- Discover players
- Create match
- List upcoming matches
- Direct chat
- Profile screen
- Venue search/listing
- Supabase schema and RLS policies

Still missing or incomplete:

- Real AI-based matchmaking and compatibility scores
- Join match flow and participant tracking
- Match invitations and notifications
- Venue booking and availability
- Ratings/reviews after matches
- Editable profile screen
- Forgot password and social login
- Club, academy, coach, mentor modules
- Live scores
- Sports challenges
- Sponsorship/career features
- Admin/moderation controls

## Suggested FYP Implementation Priority

For a strong working demo, prioritize:

1. Auth and profile management
2. Player discovery with basic matchmaking filters
3. Match creation and joining
4. Venue discovery
5. In-app chat
6. Ratings and feedback
7. Notifications or invitation status

Advanced features such as full AI, payments, sponsorship, live scores, clubs, and coaches can be presented as future enhancements unless required by the supervisor.
