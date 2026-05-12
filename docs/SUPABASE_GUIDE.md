# Supabase Setup & Usage Guide

Complete overview of how your SportsMatch app uses Supabase.

---

## 1. Supabase Initialization

**Location:** `frontend/utils/supabase.ts`

```typescript
// Environment Variables Required:
EXPO_PUBLIC_SUPABASE_URL=https://[your-project].supabase.co
EXPO_PUBLIC_SUPABASE_KEY=[your-anon-key]
```

**Features:**
- ✅ AsyncStorage for session persistence (Mobile/Native)
- ✅ Auto-refresh tokens
- ✅ Deep link support for OAuth redirects
- ✅ Web/Android/iOS cross-platform

**Code:**
```typescript
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,        // Persist sessions
    autoRefreshToken: true,        // Refresh expired tokens
    persistSession: true,          // Keep logged in
    detectSessionInUrl: false,     // For OAuth redirects
  }
});
```

---

## 2. Database Tables

### **Profiles** - User accounts & stats
```sql
id (uuid, PRIMARY KEY) - From auth.users
full_name text
username text (unique)
email text
phone text
city text
favorite_sport text
skill_level text (Beginner/Intermediate/Advanced)
bio text
avatar_url text
rating numeric(3,2)         -- User rating (1-5)
total_matches integer       -- Total matches played
wins integer                -- Total wins
created_at timestamptz
updated_at timestamptz
```

### **Matches** - Sports match events
```sql
id (uuid, PRIMARY KEY)
host_user_id (uuid) -> references profiles.id
venue_id (uuid)
sport text                  -- Football, Cricket, Tennis, etc.
level text                  -- Skill level required
location text               -- Match location
scheduled_at timestamptz    -- When the match is
max_players integer         -- Max capacity
current_players integer     -- Players joined
status text                 -- open | full | cancelled | completed
created_at timestamptz
```

### **Match Participants** - Who joined which match
```sql
id (uuid, PRIMARY KEY)
match_id (uuid) -> references matches.id
user_id (uuid) -> references profiles.id
role text                   -- host | player
status text                 -- accepted | left | removed
created_at timestamptz
unique(match_id, user_id)   -- One record per player per match
```

### **Chat Rooms** - Group & direct message chats
```sql
id (uuid, PRIMARY KEY)
type text                   -- direct | group
name text
match_id (uuid)            -- For group match chats
created_by (uuid)
created_at timestamptz
```

### **Chat Room Members** - Who's in each chat
```sql
id (uuid, PRIMARY KEY)
room_id (uuid) -> references chat_rooms.id
user_id (uuid) -> references profiles.id
created_at timestamptz
```

### **Chat Messages** - Individual messages
```sql
id (uuid, PRIMARY KEY)
room_id (uuid) -> references chat_rooms.id
user_id (uuid) -> references profiles.id
content text
created_at timestamptz
```

### **Direct Messages** - 1-on-1 messages
```sql
id (uuid, PRIMARY KEY)
sender_id (uuid) -> references profiles.id
receiver_id (uuid) -> references profiles.id
content text
created_at timestamptz
```

### **Reviews** - Post-match ratings
```sql
id (uuid, PRIMARY KEY)
match_id (uuid) -> references matches.id
reviewer_id (uuid) -> references profiles.id
reviewed_user_id (uuid) -> references profiles.id
rating integer              -- 1-5 stars
feedback text
created_at timestamptz
```

### **Match Invitations** - Pending player invites
```sql
id (uuid, PRIMARY KEY)
match_id (uuid) -> references matches.id
sender_id (uuid) -> references profiles.id
receiver_id (uuid) -> references profiles.id
status text                 -- pending | accepted | declined
created_at timestamptz
```

### **Venue Bookings** - Venue reservations
```sql
id (uuid, PRIMARY KEY)
venue_id (uuid)
user_id (uuid) -> references profiles.id
match_id (uuid) -> references matches.id (nullable)
starts_at timestamptz
duration_minutes integer
status text                 -- pending | confirmed | cancelled
created_at timestamptz
```

### **Venues** - Sports facilities
```sql
id (uuid, PRIMARY KEY)
name text
address text
phone text
rating numeric(3,1)
reviews_count integer
sports text[]               -- Array: ['Football', 'Cricket', ...]
hours text
latitude numeric
longitude numeric
surface_type text           -- Grass | Mixed | Indoor
google_maps_url text
created_at timestamptz
```

---

## 3. Authentication Flow

**Location:** `frontend/services/auth.ts`

### Email/Password Authentication
```typescript
// Sign up
signUpWithEmail({
  email, password,
  fullName, username, phone, city, favoriteSport, skillLevel
})
// Creates: auth.users record + profiles row

// Sign in
signInWithEmail(email, password)

// Sign out
signOut()

// Password reset
resetPassword(email)

// Get current user
getCurrentUser()
```

### OAuth (New)
```typescript
// Google sign-in
signInWithGoogle()

// Facebook sign-in
signInWithFacebook()
```

---

## 4. Service Modules

### **profiles.ts** - User profile operations
```typescript
getCurrentProfile()              // Get logged-in user's profile
updateCurrentProfile(data)       // Update profile
getDiscoverProfiles()            // Find compatible players
getProfileById(userId)           // Get specific player
getPlayerStats(userId)           // Match count, wins, rating
findTopRatedPlayers()            // Rankings
```

### **matches.ts** - Match management
```typescript
createMatch(matchData)           // Create new match
joinMatch(matchId)               // Join as player
leaveMatch(matchId)              // Leave match
cancelMatch(matchId)             // Cancel match
completeMatch(matchId)           // Mark as finished
getOpenMatches()                 // Find available matches
getMyMatches()                   // User's matches
getMatchDetails(matchId)         // Full match info
updateMatchStatus(matchId)       // Update status
getPlayerStats(userId)           // Stats for discover
```

### **chat.ts** - Messaging
```typescript
sendDirectMessage(receiverId)    // 1-on-1 message
getDirectMessages(userId)        // Message history
createGroupChatRoom()            // Create match chat
sendGroupMessage(roomId)         // Message to group
getGroupMessages(roomId)         // Group message history
getOrCreateDirectRoom()          // DM room setup
```

### **reviews.ts** - Ratings
```typescript
submitReview()                   // Rate player after match
getPlayerReviews(userId)         // Get player's ratings
```

### **venues.ts** - Venue booking
```typescript
getVenues()                      // All venues
getVenueById(id)                 // Specific venue
searchVenues(query)              // Search by name
bookVenue()                      // Reserve venue
getVenueBookings()               // User's reservations
```

---

## 5. How Data Flows

### **User Registration**
```
1. User fills signup form
   ↓
2. signUpWithEmail() called
   ↓
3. Supabase creates auth.users record
   ↓
4. Service creates profiles row with user data
   ↓
5. User logged in automatically
   ↓
6. Redirected to home screen
```

### **Creating a Match**
```
1. User fills match details (sport, location, time, etc.)
   ↓
2. createMatch() inserts into matches table
   ↓
3. Auto-add host as participant in match_participants
   ↓
4. Auto-create group chat room for the match
   ↓
5. Match appears on Discover screen for others
```

### **Joining a Match**
```
1. Player views match details
   ↓
2. Taps "Join Match"
   ↓
3. joinMatch() creates record in match_participants
   ↓
4. Adds player to match's group chat
   ↓
5. Increments current_players count
   ↓
6. If full, status changes to 'full'
```

### **Messaging**
```
Direct Message Flow:
- sendDirectMessage() → direct_messages table

Group Chat Flow:
- Match created → auto chat_rooms record
- Player joins match → added to chat_room_members
- sendGroupMessage() → chat_messages table
- All members see message in real-time (if subscribed)
```

### **Post-Match Ratings**
```
1. Match marked as completed
   ↓
2. Players can submit reviews
   ↓
3. submitReview() inserts into reviews table
   ↓
4. Reviewed player's rating recalculated
   ↓
5. Stats updated (wins, total_matches)
```

---

## 6. Real-Time Features (Optional)

Supabase supports real-time subscriptions. Currently not fully implemented, but ready:

```typescript
// Example: Subscribe to new messages
supabase
  .channel(`room_${roomId}`)
  .on('postgres_changes', 
    { event: 'INSERT', schema: 'public', table: 'chat_messages' },
    (payload) => { /* new message received */ }
  )
  .subscribe();
```

---

## 7. Row Level Security (RLS)

Supabase has RLS enabled. Users can only:
- ✅ View public profiles
- ✅ Edit their own profile
- ✅ Access matches they're part of
- ✅ See their own messages

**Enable RLS in Supabase Console:**
- Go to Authentication → Policies
- Add policies for each table

---

## 8. Setup Checklist

### Initial Setup
- [ ] Create Supabase account & project
- [ ] Get Project URL and Anon Key
- [ ] Create `frontend/.env.local` with credentials
- [ ] Run `frontend/supabase/schema.sql` in SQL editor

### OAuth Setup (New)
- [ ] Set up Google OAuth credentials
- [ ] Set up Facebook OAuth credentials
- [ ] Add credentials to Supabase Providers
- [ ] Test OAuth sign-in

### Deployment
- [ ] Test on Android emulator/device
- [ ] Test on iOS simulator/device
- [ ] Test on web browser
- [ ] Verify production Supabase project
- [ ] Update `frontend/.env.local` for production

---

## 9. Testing Queries

Run these in Supabase SQL Editor to verify setup:

```sql
-- Check profiles
SELECT COUNT(*) FROM profiles;

-- Check matches
SELECT COUNT(*) FROM matches WHERE status = 'open';

-- Check chat rooms
SELECT COUNT(*) FROM chat_rooms;

-- Check reviews
SELECT AVG(rating) as avg_rating FROM reviews;

-- Get a specific user's matches
SELECT m.* FROM matches m
JOIN match_participants mp ON m.id = mp.match_id
WHERE mp.user_id = '[USER_UUID]' AND mp.status = 'accepted';
```

---

## 10. Common Issues & Solutions

| Issue | Solution |
|-------|----------|
| "Missing Supabase env vars" | Check `frontend/.env.local` - URL and key must be correct |
| "Unauthorized" on queries | Check RLS policies or use correct anon key |
| "Session expired" | Token refresh should be automatic, restart app if needed |
| "OAuth redirect loop" | Verify redirect URI in Supabase and OAuth provider |
| "Can't join match" | Check `max_players` vs `current_players` count |
| "No messages showing" | Check if in correct chat_room or direct_messages table |

---

## 11. Architecture Diagram

```
┌─────────────────────────────────────────────────────┐
│              React Native App (Expo)                 │
│  - Profile Screen                                   │
│  - Discover Matches                                 │
│  - Create/Join Matches                              │
│  - Chat & Messaging                                 │
│  - Venues & Booking                                 │
└──────────────────┬──────────────────────────────────┘
                   │
              Services Layer
        (auth, profiles, matches, chat, venues)
                   │
                   ▼
        ┌──────────────────────┐
        │    Supabase Client   │
        │  - Authentication    │
        │  - Database (REST)   │
        │  - Real-time (WebSockets - optional)
        │  - File Storage      │
        └──────────┬───────────┘
                   │
                   ▼
        ┌──────────────────────┐
        │   Supabase Backend   │
        │  - PostgreSQL DB     │
        │  - Auth (JWT)        │
        │  - RLS Policies      │
        │  - Edge Functions    │
        └──────────────────────┘
```

---

## Resources

- [Supabase Documentation](https://supabase.com/docs)
- [Supabase JavaScript Client](https://supabase.com/docs/reference/javascript)
- [Supabase RLS Guide](https://supabase.com/docs/guides/auth/row-level-security)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
