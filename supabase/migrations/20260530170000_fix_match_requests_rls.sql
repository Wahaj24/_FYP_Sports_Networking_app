-- Ensure match join requests can be created, read, and updated by the right users.
-- This fixes cancel/request sync where UPDATE could fail under RLS and leave rows pending.

alter table public.match_requests enable row level security;

drop policy if exists "match_requests_select_all" on public.match_requests;
create policy "match_requests_select_all"
on public.match_requests
for select
to authenticated
using (true);

drop policy if exists "match_requests_insert_own" on public.match_requests;
create policy "match_requests_insert_own"
on public.match_requests
for insert
to authenticated
with check (requester_id = auth.uid());

drop policy if exists "match_requests_update_requester_or_host" on public.match_requests;
create policy "match_requests_update_requester_or_host"
on public.match_requests
for update
to authenticated
using (
  requester_id = auth.uid()
  or exists (
    select 1
    from public.matches
    where matches.id = match_requests.match_id
      and matches.host_user_id = auth.uid()
  )
)
with check (
  requester_id = auth.uid()
  or exists (
    select 1
    from public.matches
    where matches.id = match_requests.match_id
      and matches.host_user_id = auth.uid()
  )
);
