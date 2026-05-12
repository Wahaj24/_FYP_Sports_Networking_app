-- Supabase Realtime direct chat setup
-- Run this in Supabase SQL editor after profiles table exists.

create extension if not exists "pgcrypto";

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user1_id uuid not null references public.profiles(id) on delete cascade,
  user2_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (user1_id <> user2_id)
);

create unique index if not exists idx_conversations_unique_pair
on public.conversations (
  least(user1_id, user2_id),
  greatest(user1_id, user2_id)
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

create index if not exists idx_messages_conversation_created
on public.messages (conversation_id, created_at);

create index if not exists idx_messages_receiver_read
on public.messages (receiver_id, is_read);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;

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

-- Enable realtime broadcasts for these tables.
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
