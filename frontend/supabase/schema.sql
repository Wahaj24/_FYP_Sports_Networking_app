-- Sports Matchmaking minimal backend schema for this app

create extension if not exists "pgcrypto";

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null,
  username text unique,
  email text,
  phone text,
  city text,
  favorite_sport text,
  skill_level text,
  bio text,
  avatar_url text,
  rating numeric(3,2) default 4.5,
  total_matches integer default 0,
  wins integer default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  host_user_id uuid not null references public.profiles(id) on delete cascade,
  venue_id uuid,
  sport text not null,
  level text,
  location text not null,
  scheduled_at timestamptz not null,
  max_players integer not null check (max_players > 1),
  current_players integer not null default 1,
  status text not null default 'open' check (status in ('open', 'full', 'cancelled', 'completed')),
  created_at timestamptz not null default now()
);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.match_participants (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'player' check (role in ('host', 'player')),
  status text not null default 'accepted' check (status in ('accepted', 'left', 'removed')),
  created_at timestamptz not null default now(),
  unique(match_id, user_id)
);

create table if not exists public.match_invitations (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  unique(match_id, receiver_id)
);

create table if not exists public.venue_bookings (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid references public.matches(id) on delete set null,
  starts_at timestamptz not null,
  duration_minutes integer not null default 60 check (duration_minutes > 0),
  status text not null default 'confirmed' check (status in ('pending', 'confirmed', 'cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewed_user_id uuid not null references public.profiles(id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  feedback text,
  created_at timestamptz not null default now(),
  unique(match_id, reviewer_id, reviewed_user_id),
  check (reviewer_id <> reviewed_user_id)
);

create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('direct', 'group')),
  name text,
  match_id uuid references public.matches(id) on delete cascade,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(room_id, user_id)
);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.chat_rooms(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user1_id uuid not null references public.profiles(id) on delete cascade,
  user2_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user1_id <> user2_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);

create index if not exists idx_profiles_favorite_sport on public.profiles (favorite_sport);
create index if not exists idx_matches_scheduled_at on public.matches (scheduled_at desc);
create index if not exists idx_messages_pair_created on public.direct_messages (sender_id, receiver_id, created_at desc);
create index if not exists idx_match_participants_match on public.match_participants (match_id);
create index if not exists idx_match_participants_user on public.match_participants (user_id);
create index if not exists idx_match_invitations_receiver on public.match_invitations (receiver_id, status);
create unique index if not exists idx_venue_bookings_slot
  on public.venue_bookings (venue_id, starts_at)
  where status in ('pending', 'confirmed');
create index if not exists idx_reviews_reviewed on public.reviews (reviewed_user_id);
create index if not exists idx_chat_members_user on public.chat_room_members (user_id);
create index if not exists idx_chat_messages_room_created on public.chat_messages (room_id, created_at desc);
create unique index if not exists idx_conversations_unique_pair
  on public.conversations (least(user1_id, user2_id), greatest(user1_id, user2_id));
create index if not exists idx_messages_conversation_created on public.messages (conversation_id, created_at);
create index if not exists idx_messages_receiver_read on public.messages (receiver_id, is_read);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.direct_messages enable row level security;
alter table public.match_participants enable row level security;
alter table public.match_invitations enable row level security;
alter table public.venue_bookings enable row level security;
alter table public.reviews enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.chat_room_members enable row level security;
alter table public.chat_messages enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Profiles: authenticated users can read profiles, but only edit their own profile
drop policy if exists profiles_select_authenticated on public.profiles;
create policy profiles_select_authenticated
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Matches: all authenticated users can read open matches; only host can insert/update/delete own rows
drop policy if exists matches_select_authenticated on public.matches;
create policy matches_select_authenticated
  on public.matches for select
  to authenticated
  using (true);

drop policy if exists matches_insert_own on public.matches;
create policy matches_insert_own
  on public.matches for insert
  to authenticated
  with check (auth.uid() = host_user_id);

drop policy if exists matches_update_own on public.matches;
create policy matches_update_own
  on public.matches for update
  to authenticated
  using (auth.uid() = host_user_id)
  with check (auth.uid() = host_user_id);

drop policy if exists matches_delete_own on public.matches;
create policy matches_delete_own
  on public.matches for delete
  to authenticated
  using (auth.uid() = host_user_id);

-- Messages: only sender/receiver can read or insert the messages they participate in
drop policy if exists direct_messages_select_participants on public.direct_messages;
create policy direct_messages_select_participants
  on public.direct_messages for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists direct_messages_insert_participant on public.direct_messages;
create policy direct_messages_insert_participant
  on public.direct_messages for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists match_participants_select_related on public.match_participants;
create policy match_participants_select_related
  on public.match_participants for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.matches m where m.id = match_id and m.host_user_id = auth.uid())
    or exists (select 1 from public.match_participants mp where mp.match_id = match_participants.match_id and mp.user_id = auth.uid() and mp.status = 'accepted')
  );

drop policy if exists match_participants_insert_self_or_host on public.match_participants;
create policy match_participants_insert_self_or_host
  on public.match_participants for insert
  to authenticated
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.matches m where m.id = match_id and m.host_user_id = auth.uid())
  );

drop policy if exists match_participants_update_self_or_host on public.match_participants;
create policy match_participants_update_self_or_host
  on public.match_participants for update
  to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.matches m where m.id = match_id and m.host_user_id = auth.uid())
  )
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.matches m where m.id = match_id and m.host_user_id = auth.uid())
  );

drop policy if exists match_invitations_select_related on public.match_invitations;
create policy match_invitations_select_related
  on public.match_invitations for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

drop policy if exists match_invitations_insert_sender on public.match_invitations;
create policy match_invitations_insert_sender
  on public.match_invitations for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists match_invitations_update_receiver on public.match_invitations;
create policy match_invitations_update_receiver
  on public.match_invitations for update
  to authenticated
  using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

drop policy if exists venue_bookings_select_own on public.venue_bookings;
create policy venue_bookings_select_own
  on public.venue_bookings for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists venue_bookings_insert_own on public.venue_bookings;
create policy venue_bookings_insert_own
  on public.venue_bookings for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists reviews_select_authenticated on public.reviews;
create policy reviews_select_authenticated
  on public.reviews for select
  to authenticated
  using (true);

drop policy if exists reviews_insert_participant on public.reviews;
create policy reviews_insert_participant
  on public.reviews for insert
  to authenticated
  with check (
    auth.uid() = reviewer_id
    and exists (select 1 from public.match_participants mp where mp.match_id = reviews.match_id and mp.user_id = auth.uid() and mp.status = 'accepted')
    and exists (select 1 from public.match_participants mp where mp.match_id = reviews.match_id and mp.user_id = reviewed_user_id and mp.status = 'accepted')
  );

drop policy if exists chat_rooms_select_member on public.chat_rooms;
create policy chat_rooms_select_member
  on public.chat_rooms for select
  to authenticated
  using (
    created_by = auth.uid()
    or exists (select 1 from public.chat_room_members crm where crm.room_id = id and crm.user_id = auth.uid())
  );

drop policy if exists chat_rooms_insert_creator on public.chat_rooms;
create policy chat_rooms_insert_creator
  on public.chat_rooms for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists chat_room_members_select_member on public.chat_room_members;
create policy chat_room_members_select_member
  on public.chat_room_members for select
  to authenticated
  using (user_id = auth.uid() or exists (select 1 from public.chat_room_members mine where mine.room_id = chat_room_members.room_id and mine.user_id = auth.uid()));

drop policy if exists chat_room_members_insert_self_or_creator on public.chat_room_members;
create policy chat_room_members_insert_self_or_creator
  on public.chat_room_members for insert
  to authenticated
  with check (
    user_id = auth.uid()
    or exists (select 1 from public.chat_rooms cr where cr.id = room_id and cr.created_by = auth.uid())
  );

drop policy if exists chat_messages_select_member on public.chat_messages;
create policy chat_messages_select_member
  on public.chat_messages for select
  to authenticated
  using (exists (select 1 from public.chat_room_members crm where crm.room_id = chat_messages.room_id and crm.user_id = auth.uid()));

drop policy if exists chat_messages_insert_member on public.chat_messages;
create policy chat_messages_insert_member
  on public.chat_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (select 1 from public.chat_room_members crm where crm.room_id = chat_messages.room_id and crm.user_id = auth.uid())
  );

drop policy if exists conversations_select_member on public.conversations;
create policy conversations_select_member
  on public.conversations for select
  to authenticated
  using (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists conversations_insert_member on public.conversations;
create policy conversations_insert_member
  on public.conversations for insert
  to authenticated
  with check (auth.uid() = user1_id or auth.uid() = user2_id);

drop policy if exists messages_select_conversation_member on public.messages;
create policy messages_select_conversation_member
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
      and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists messages_insert_sender on public.messages;
create policy messages_insert_sender
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
      and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );

drop policy if exists messages_update_receiver_read on public.messages;
create policy messages_update_receiver_read
  on public.messages for update
  to authenticated
  using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

do $$
begin
  alter publication supabase_realtime add table public.conversations;
exception
  when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
end $$;

-- Venues table: all real Lahore sports venues
create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null,
  phone text,
  city text default 'Lahore',
  latitude numeric(10, 8),
  longitude numeric(11, 8),
  google_maps_url text,
  google_maps_embed_url text,
  rating numeric(2, 1),
  reviews_count integer,
  sports text[],
  hours text,
  surface_type text,
  capacity integer,
  photos text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_venues_city on public.venues (city);
create index if not exists idx_venues_sports on public.venues using gin (sports);
create index if not exists idx_venues_rating on public.venues (rating desc);

drop trigger if exists trg_venues_updated_at on public.venues;
create trigger trg_venues_updated_at
before update on public.venues
for each row
execute function public.set_updated_at();

alter table public.venues enable row level security;

-- Venues: all authenticated users can read venues
drop policy if exists venues_select_authenticated on public.venues;
create policy venues_select_authenticated
  on public.venues for select
  to authenticated
  using (true);

-- Seed data: 30 real Lahore sports venues - UPDATED
insert into public.venues (name, address, phone, rating, reviews_count, sports, hours, latitude, longitude, google_maps_url, surface_type) values
('LDA Sports Complex Johar Town', 'Khayaban-e-Firdousi, Johar Town, Lahore', '0300 4446506', 4.4, 811, ARRAY['Swimming', 'Tennis', 'Badminton', 'Basketball', 'Squash', 'Gym'], 'Opens 4pm', 31.4606, 74.2844, 'https://www.google.com/maps/search/LDA+Sports+Complex+Johar+Town+Lahore', 'Mixed'),
('DHA Sports Complex Lahore', 'Street 25, DHA, Lahore', '(042) 37186411', 4.3, 992, ARRAY['Football', 'Cricket', 'Basketball', 'Badminton', 'Volleyball', 'Gym'], 'Closes 10:30pm', 31.4690, 74.3850, 'https://www.google.com/maps/search/DHA+Sports+Complex+Lahore', 'Mixed'),
('Sector G Sports Complex DHA', 'Street 10, DHA Phase 5, Lahore', '(042) 37170000', 4.4, 1200, ARRAY['Football', 'Cricket', 'Basketball', 'Tennis', 'Swimming'], 'Closes 9pm', 31.4750, 74.3900, 'https://www.google.com/maps/search/Sector+G+Sports+Complex+DHA+Lahore', 'Mixed'),
('Defence Raya Sports Club', 'DHA Phase 6, Lahore', '(042) 111 729 729', 4.6, 1500, ARRAY['Golf', 'Swimming', 'Gym', 'Tennis', 'Football'], 'Closes 11pm', 31.4500, 74.4100, 'https://www.google.com/maps/search/Defence+Raya+Sports+Club+Lahore', 'Mixed'),
('Johar Town Football Ground', 'Near Expo Center, Johar Town', NULL, 4.2, NULL, ARRAY['Football', 'Cricket'], 'Open 24 hours', 31.4695, 74.2728, 'https://www.google.com/maps/search/Johar+Town+Football+Ground+Lahore', 'Grass'),
('Model Town Sports Club', 'Model Town, Lahore', '(042) 35869547', 4.5, 300, ARRAY['Tennis', 'Swimming', 'Cricket', 'Gym'], 'Closes 10pm', 31.4800, 74.3200, 'https://www.google.com/maps/search/Model+Town+Sports+Club+Lahore', 'Mixed'),
('Model Town Football Ground', 'Block H, Model Town', NULL, 4.3, NULL, ARRAY['Football', 'Cricket'], 'Open 24 hours', 31.4780, 74.3220, 'https://www.google.com/maps/search/Model+Town+Football+Ground+Lahore', 'Grass'),
('Gulberg Sports Complex', 'Gulberg III, Lahore', NULL, 4.2, NULL, ARRAY['Gym', 'Badminton', 'Fitness'], 'Closes 9pm', 31.5204, 74.3587, 'https://www.google.com/maps/search/Gulberg+Sports+Complex+Lahore', 'Indoor'),
('Pace Sports Club Gulberg', 'Gulberg II, Lahore', NULL, 4.1, NULL, ARRAY['Gym', 'Indoor Sports'], 'Closes 10pm', 31.5150, 74.3500, 'https://www.google.com/maps/search/Pace+Sports+Club+Gulberg+Lahore', 'Indoor'),
('Bahria Sports Complex', 'Bahria Town Lahore', NULL, 4.5, 600, ARRAY['Cricket', 'Football', 'Tennis', 'Swimming'], 'Closes 10pm', 31.3700, 74.1800, 'https://www.google.com/maps/search/Bahria+Sports+Complex+Lahore', 'Mixed'),
('Bahria Eiffel Tower Sports Area', 'Bahria Town Lahore', NULL, 4.3, NULL, ARRAY['Football', 'Cricket'], 'Open 24 hours', 31.3680, 74.1850, 'https://www.google.com/maps/search/Bahria+Town+Sports+Ground+Eiffel+Tower+Lahore', 'Grass'),
('Johar Town Indoor Sports Arena', 'Johar Town Lahore', NULL, 4.4, NULL, ARRAY['Badminton', 'Basketball', 'Futsal'], 'Open 24 hours', 31.4680, 74.2740, 'https://www.google.com/maps/search/Indoor+Sports+Arena+Johar+Town+Lahore', 'Indoor'),
('DHA Phase 8 Sports Complex', 'DHA Phase 8 Lahore', NULL, 4.3, NULL, ARRAY['Football', 'Cricket', 'Gym'], 'Closes 10pm', 31.4800, 74.4300, 'https://www.google.com/maps/search/DHA+Phase+8+Sports+Complex+Lahore', 'Mixed'),
('Model Town Cricket Ground', 'Model Town Lahore', NULL, 4.2, NULL, ARRAY['Cricket'], 'Open 24 hours', 31.4820, 74.3250, 'https://www.google.com/maps/search/Model+Town+Cricket+Ground+Lahore', 'Grass'),
('Gulberg Gymkhana Sports Club', 'Gulberg Lahore', NULL, 4.4, NULL, ARRAY['Tennis', 'Squash', 'Swimming', 'Gym'], 'Closes 11pm', 31.5220, 74.3550, 'https://www.google.com/maps/search/Gymkhana+Club+Gulberg+Lahore', 'Mixed'),
('Johar Town Cricket Ground', 'Block G1, Johar Town', NULL, 4.2, NULL, ARRAY['Cricket', 'Football'], 'Open 24 hours', 31.4700, 74.2760, 'https://www.google.com/maps/search/Johar+Town+Cricket+Ground+Lahore', 'Grass'),
('UMT Sports Complex', 'UMT Johar Town', '(042) 111300200', 4.5, 200, ARRAY['Basketball', 'Badminton', 'Gym', 'Football'], 'Closes 9pm', 31.4480, 74.2680, 'https://www.google.com/maps/search/UMT+Sports+Complex+Lahore', 'Mixed'),
('DHA Phase 6 Football Ground', 'DHA Phase 6', NULL, 4.3, NULL, ARRAY['Football', 'Cricket'], 'Open 24 hours', 31.4600, 74.4000, 'https://www.google.com/maps/search/DHA+Phase+6+Football+Ground+Lahore', 'Grass'),
('DHA Phase 4 Sports Club', 'DHA Phase 4', NULL, 4.4, NULL, ARRAY['Tennis', 'Squash', 'Gym', 'Swimming'], 'Closes 10pm', 31.4700, 74.3700, 'https://www.google.com/maps/search/DHA+Phase+4+Sports+Club+Lahore', 'Mixed'),
('Defence National Club Sports Complex', 'DHA Phase 5', '(042) 111362362', 4.5, 900, ARRAY['Swimming', 'Tennis', 'Gym', 'Basketball'], 'Closes 11pm', 31.4755, 74.3800, 'https://www.google.com/maps/search/Defence+National+Club+Lahore', 'Mixed'),
('Bahria Town Football Arena', 'Bahria Town', NULL, 4.3, NULL, ARRAY['Football', 'Futsal'], 'Open 24 hours', 31.3720, 74.1820, 'https://www.google.com/maps/search/Bahria+Town+Football+Arena+Lahore', 'Grass'),
('Bahria Safari Sports Complex', 'Bahria Orchard', NULL, 4.4, NULL, ARRAY['Cricket', 'Football', 'Tennis'], 'Closes 10pm', 31.3600, 74.1700, 'https://www.google.com/maps/search/Bahria+Safari+Sports+Complex+Lahore', 'Mixed'),
('Gulberg Indoor Arena', 'Gulberg III', NULL, 4.2, NULL, ARRAY['Badminton', 'Futsal', 'Basketball'], 'Open 24 hours', 31.5190, 74.3570, 'https://www.google.com/maps/search/Gulberg+Indoor+Arena+Lahore', 'Indoor'),
('Gulberg Football Ground', 'Gulberg', NULL, 4.1, NULL, ARRAY['Football'], 'Open 24 hours', 31.5210, 74.3600, 'https://www.google.com/maps/search/Gulberg+Football+Ground+Lahore', 'Grass'),
('Model Town Indoor Sports Complex', 'Model Town', NULL, 4.3, NULL, ARRAY['Badminton', 'Table Tennis', 'Basketball'], 'Closes 10pm', 31.4790, 74.3210, 'https://www.google.com/maps/search/Model+Town+Indoor+Sports+Complex+Lahore', 'Indoor'),
('Model Town Tennis Club', 'Model Town', NULL, 4.4, NULL, ARRAY['Tennis'], 'Closes 9pm', 31.4810, 74.3230, 'https://www.google.com/maps/search/Model+Town+Tennis+Club+Lahore', 'Grass'),
('Johar Town Sports Arena', 'Johar Town', NULL, 4.3, NULL, ARRAY['Football', 'Cricket', 'Futsal'], 'Open 24 hours', 31.4670, 74.2730, 'https://www.google.com/maps/search/Johar+Town+Sports+Arena+Lahore', 'Mixed'),
('DHA Phase 7 Sports Ground', 'DHA Phase 7', NULL, 4.2, NULL, ARRAY['Football', 'Cricket'], 'Open 24 hours', 31.4850, 74.4100, 'https://www.google.com/maps/search/DHA+Phase+7+Sports+Ground+Lahore', 'Grass'),
('Bahria Town Cricket Stadium', 'Bahria Town', NULL, 4.5, NULL, ARRAY['Cricket'], 'Closes 10pm', 31.3690, 74.1830, 'https://www.google.com/maps/search/Bahria+Town+Cricket+Stadium+Lahore', 'Grass'),
('Bahria Town Indoor Sports Club', 'Bahria Town', NULL, 4.3, NULL, ARRAY['Badminton', 'Gym', 'Table Tennis'], 'Closes 10pm', 31.3710, 74.1810, 'https://www.google.com/maps/search/Bahria+Town+Indoor+Sports+Club+Lahore', 'Indoor')
on conflict do nothing;
