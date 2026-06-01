/**
 * types/coaches.ts
 * TypeScript interfaces mirroring the Supabase coaches schema.
 */

export type CoachStatus = 'active' | 'inactive';
export type SlotStatus = 'available' | 'booked' | 'blocked' | 'cancelled';
export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'completed';
export type PaymentStatus = 'unpaid' | 'paid';

export interface Coach {
  id: string;
  user_id: string | null;
  full_name: string;
  sport: string;
  experience_years: number;
  bio: string | null;
  rating: number;
  price_per_session: number;
  avatar_url: string | null;
  club_id: string | null;
  main_venue_id: string | null;
  city: string;
  verified: boolean;
  status: CoachStatus;
  created_at: string;
  profiles?: {
    full_name: string | null;
    avatar_url: string | null;
  } | null;
  club?: {
    id?: string;
    name: string;
  } | null;
  main_venue?: {
    id: string;
    name: string;
    city?: string | null;
    location?: string | null;
  } | null;
  venues?: {
    id: string;
    name: string;
    city?: string | null;
    location?: string | null;
  }[];
  is_demo?: boolean;
}

export interface CoachVenue {
  id: string;
  coach_id: string;
  venue_id: string;
  created_at: string;
}

export interface CoachAvailabilitySlot {
  id: string;
  coach_id: string;
  date: string; // YYYY-MM-DD
  start_time: string; // HH:mm:ss
  end_time: string; // HH:mm:ss
  status: SlotStatus;
  created_at: string;
  updated_at: string;
}

export interface CoachBooking {
  id: string;
  coach_id: string;
  user_id: string;
  slot_id: string;
  venue_id: string | null;
  booking_date: string;
  start_time: string;
  end_time: string;
  booking_status: BookingStatus;
  payment_status: PaymentStatus;
  created_at: string;
  coach?: {
    id?: string;
    full_name: string;
    sport?: string | null;
    avatar_url?: string | null;
    city?: string | null;
  } | null;
  venue?: {
    id?: string;
    name: string;
    city?: string | null;
    location?: string | null;
  } | null;
  is_demo?: boolean;
}
