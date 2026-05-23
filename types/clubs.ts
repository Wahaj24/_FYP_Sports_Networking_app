/**
 * types/clubs.ts
 * TypeScript interfaces mirroring the Supabase clubs schema.
 */

export type ClubStatus = 'active' | 'inactive';
export type ClubRole = 'admin' | 'coach' | 'member';
export type ClubMemberStatus = 'pending' | 'approved' | 'rejected' | 'removed';
export type ClubEventStatus = 'upcoming' | 'live' | 'completed' | 'cancelled';
export type ClubEventParticipantStatus = 'joined' | 'cancelled' | 'attended';

export interface Club {
  id: string;
  name: string;
  description: string | null;
  sport: string;
  logo_url: string | null;
  location: string | null;
  city: string;
  main_venue_id: string | null;
  created_by: string;
  status: ClubStatus;
  max_members: number | null;
  current_members: number;
  created_at: string;
}

export interface ClubVenue {
  id: string;
  club_id: string;
  venue_id: string;
  created_at: string;
}

export interface ClubMember {
  id: string;
  club_id: string;
  user_id: string;
  role: ClubRole;
  status: ClubMemberStatus;
  joined_at: string | null;
  created_at: string;
}

export interface ClubEvent {
  id: string;
  club_id: string;
  venue_id: string | null;
  title: string;
  description: string | null;
  sport: string;
  event_date: string; // YYYY-MM-DD
  start_time: string; // HH:mm:ss
  end_time: string; // HH:mm:ss
  max_participants: number;
  current_participants: number;
  status: ClubEventStatus;
  chat_id: string | null;
  created_at: string;
}

export interface ClubEventParticipant {
  id: string;
  event_id: string;
  user_id: string;
  status: ClubEventParticipantStatus;
  joined_at: string;
}
