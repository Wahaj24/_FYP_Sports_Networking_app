alter table public.messages
  add column if not exists is_deleted boolean not null default false;

alter table public.messages
  add column if not exists deleted_at timestamptz;

create table if not exists public.chat_clears (
  id uuid primary key default gen_random_uuid(),
  chat_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  cleared_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (chat_id, user_id)
);

create index if not exists idx_chat_clears_chat_user
on public.chat_clears (chat_id, user_id);

alter table public.chat_clears enable row level security;

drop policy if exists chat_clears_select_owner on public.chat_clears;
create policy chat_clears_select_owner
  on public.chat_clears for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists chat_clears_insert_owner on public.chat_clears;
create policy chat_clears_insert_owner
  on public.chat_clears for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists chat_clears_update_owner on public.chat_clears;
create policy chat_clears_update_owner
  on public.chat_clears for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists messages_update_sender_or_receiver on public.messages;
create policy messages_update_sender_or_receiver
  on public.messages for update
  to authenticated
  using (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
  )
  with check (
    auth.uid() = sender_id
    or auth.uid() = receiver_id
  );

do $$
begin
  alter publication supabase_realtime add table public.chat_clears;
exception
  when duplicate_object then null;
end $$;
