-- 20260515_clubs_coaches.sql
-- Migration for Clubs & Coaches Feature

-- 1. Clubs
CREATE TABLE clubs (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  sport TEXT NOT NULL,
  logo_url TEXT,
  location TEXT,
  city TEXT NOT NULL,
  main_venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  created_by UUID REFERENCES profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  max_members INTEGER,
  current_members INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Club Venues
CREATE TABLE club_venues (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  club_id UUID REFERENCES clubs(id) ON DELETE CASCADE NOT NULL,
  venue_id UUID REFERENCES venues(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(club_id, venue_id)
);

-- 3. Club Members
CREATE TABLE club_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  club_id UUID REFERENCES clubs(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'coach', 'member')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'removed')),
  joined_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(club_id, user_id)
);

-- 4. Club Events
CREATE TABLE club_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  club_id UUID REFERENCES clubs(id) ON DELETE CASCADE NOT NULL,
  venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  sport TEXT NOT NULL,
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  max_participants INTEGER NOT NULL,
  current_participants INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'live', 'completed', 'cancelled')),
  chat_id TEXT, -- Placeholder
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Club Event Participants
CREATE TABLE club_event_participants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  event_id UUID REFERENCES club_events(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  status TEXT NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'cancelled', 'attended')),
  joined_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(event_id, user_id)
);

-- 6. Coaches
CREATE TABLE coaches (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  sport TEXT NOT NULL,
  experience_years INTEGER NOT NULL DEFAULT 0,
  bio TEXT,
  rating NUMERIC(3,1) DEFAULT 0.0,
  price_per_session NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  avatar_url TEXT,
  club_id UUID REFERENCES clubs(id) ON DELETE SET NULL,
  main_venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  city TEXT NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Coach Venues
CREATE TABLE coach_venues (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  coach_id UUID REFERENCES coaches(id) ON DELETE CASCADE NOT NULL,
  venue_id UUID REFERENCES venues(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(coach_id, venue_id)
);

-- 8. Coach Availability Slots
CREATE TABLE coach_availability_slots (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  coach_id UUID REFERENCES coaches(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'booked', 'blocked', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(coach_id, date, start_time, end_time)
);

-- 9. Coach Bookings
CREATE TABLE coach_bookings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  coach_id UUID REFERENCES coaches(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  slot_id UUID REFERENCES coach_availability_slots(id) ON DELETE CASCADE NOT NULL UNIQUE,
  venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  booking_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  booking_status TEXT NOT NULL DEFAULT 'pending' CHECK (booking_status IN ('pending', 'confirmed', 'cancelled', 'completed')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Function to handle club membership status change and update capacity
CREATE OR REPLACE FUNCTION update_club_capacity()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'approved' THEN
    UPDATE clubs SET current_members = current_members + 1 WHERE id = NEW.club_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status != 'approved' AND NEW.status = 'approved' THEN
      UPDATE clubs SET current_members = current_members + 1 WHERE id = NEW.club_id;
    ELSIF OLD.status = 'approved' AND NEW.status != 'approved' THEN
      UPDATE clubs SET current_members = current_members - 1 WHERE id = NEW.club_id;
    END IF;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'approved' THEN
    UPDATE clubs SET current_members = current_members - 1 WHERE id = OLD.club_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_club_capacity_trigger
AFTER INSERT OR UPDATE OR DELETE ON club_members
FOR EACH ROW EXECUTE FUNCTION update_club_capacity();

-- Function to handle club event participant count
CREATE OR REPLACE FUNCTION update_event_capacity()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.status = 'joined' THEN
    UPDATE club_events SET current_participants = current_participants + 1 WHERE id = NEW.event_id;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status != 'joined' AND NEW.status = 'joined' THEN
      UPDATE club_events SET current_participants = current_participants + 1 WHERE id = NEW.event_id;
    ELSIF OLD.status = 'joined' AND NEW.status != 'joined' THEN
      UPDATE club_events SET current_participants = current_participants - 1 WHERE id = NEW.event_id;
    END IF;
  ELSIF TG_OP = 'DELETE' AND OLD.status = 'joined' THEN
    UPDATE club_events SET current_participants = current_participants - 1 WHERE id = OLD.event_id;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_event_capacity_trigger
AFTER INSERT OR UPDATE OR DELETE ON club_event_participants
FOR EACH ROW EXECUTE FUNCTION update_event_capacity();

-- Add RLS Policies
ALTER TABLE clubs ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE club_event_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE coaches ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_venues ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_availability_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE coach_bookings ENABLE ROW LEVEL SECURITY;

-- Clubs
CREATE POLICY "Public users can view active clubs" ON clubs FOR SELECT USING (status = 'active');
CREATE POLICY "Authenticated users can create clubs" ON clubs FOR INSERT TO authenticated WITH CHECK (auth.uid() = created_by);
CREATE POLICY "Club admins can update clubs" ON clubs FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM club_members WHERE club_id = clubs.id AND user_id = auth.uid() AND role = 'admin')
);

-- Club Venues
CREATE POLICY "Public users can view club venues" ON club_venues FOR SELECT USING (true);
CREATE POLICY "Club admins can manage club venues" ON club_venues FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM club_members WHERE club_id = club_venues.club_id AND user_id = auth.uid() AND role = 'admin')
);

-- Club Members
CREATE POLICY "Users can view members of active clubs" ON club_members FOR SELECT USING (
  EXISTS (SELECT 1 FROM clubs WHERE id = club_members.club_id AND status = 'active')
);
CREATE POLICY "Users can request to join clubs" ON club_members FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
-- club admins can approve/reject members
CREATE POLICY "Club admins can manage members" ON club_members FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM club_members AS admin_check WHERE admin_check.club_id = club_members.club_id AND admin_check.user_id = auth.uid() AND admin_check.role = 'admin')
) WITH CHECK (
  EXISTS (SELECT 1 FROM club_members AS admin_check WHERE admin_check.club_id = club_members.club_id AND admin_check.user_id = auth.uid() AND admin_check.role = 'admin')
);
-- users can update their own memberships (e.g. leave)
CREATE POLICY "Users can leave clubs" ON club_members FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete their own requests" ON club_members FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Club Events
CREATE POLICY "Public users can view club events" ON club_events FOR SELECT USING (true);
CREATE POLICY "Club admins can manage events" ON club_events FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM club_members WHERE club_id = club_events.club_id AND user_id = auth.uid() AND role = 'admin')
);

-- Club Event Participants
CREATE POLICY "Public users can view event participants" ON club_event_participants FOR SELECT USING (true);
CREATE POLICY "Users can join events" ON club_event_participants FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can leave events" ON club_event_participants FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users can cancel event joins" ON club_event_participants FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- Coaches
CREATE POLICY "Public users can view active coaches" ON coaches FOR SELECT USING (status = 'active');
CREATE POLICY "Coaches can manage their profiles" ON coaches FOR ALL TO authenticated USING (auth.uid() = user_id);

-- Coach Venues
CREATE POLICY "Public users can view coach venues" ON coach_venues FOR SELECT USING (true);
CREATE POLICY "Coaches can manage their venues" ON coach_venues FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM coaches WHERE id = coach_venues.coach_id AND user_id = auth.uid())
);

-- Coach Availability Slots
CREATE POLICY "Public users can view available slots" ON coach_availability_slots FOR SELECT USING (true);
CREATE POLICY "Coaches can manage their slots" ON coach_availability_slots FOR ALL TO authenticated USING (
  EXISTS (SELECT 1 FROM coaches WHERE id = coach_availability_slots.coach_id AND user_id = auth.uid())
);

-- Coach Bookings
CREATE POLICY "Users can view their own bookings" ON coach_bookings FOR SELECT TO authenticated USING (
  auth.uid() = user_id OR EXISTS (SELECT 1 FROM coaches WHERE id = coach_bookings.coach_id AND user_id = auth.uid())
);
CREATE POLICY "Users can book sessions" ON coach_bookings FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can manage their bookings" ON coach_bookings FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Coaches can manage their bookings" ON coach_bookings FOR UPDATE TO authenticated USING (
  EXISTS (SELECT 1 FROM coaches WHERE id = coach_bookings.coach_id AND user_id = auth.uid())
);
