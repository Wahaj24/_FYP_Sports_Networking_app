alter table public.match_requests
  add column if not exists cancelled_at timestamptz;

alter table public.match_requests
  add column if not exists cancel_count integer not null default 0;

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

drop function if exists public.cancel_match_request_atomic(uuid, uuid);

create function public.cancel_match_request_atomic(
  match_id_input uuid,
  user_id_input uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  actor_id uuid;
  pending_count integer := 0;
  next_cancel_count integer := 0;
begin
  actor_id := coalesce(auth.uid(), user_id_input);

  if actor_id is null then
    return jsonb_build_object(
      'success', false,
      'error', 'auth_required',
      'message', 'Unable to cancel request. Please try again.'
    );
  end if;

  if user_id_input is not null and actor_id <> user_id_input then
    return jsonb_build_object(
      'success', false,
      'error', 'auth_mismatch',
      'message', 'Unable to cancel request. Please try again.'
    );
  end if;

  select coalesce(max(cancel_count), 0)
    into next_cancel_count
  from public.match_requests
  where match_id = match_id_input
    and requester_id = actor_id;

  next_cancel_count := next_cancel_count + 1;

  update public.match_requests
  set
    status = 'cancelled',
    cancelled_at = now(),
    cancel_count = next_cancel_count
  where match_id = match_id_input
    and requester_id = actor_id
    and status = 'pending';

  get diagnostics pending_count = row_count;

  if pending_count = 0 then
    return jsonb_build_object(
      'success', false,
      'error', 'not_active',
      'message', 'This request is no longer active.'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'message', 'Join request cancelled',
    'cancel_count', next_cancel_count,
    'updated_count', pending_count
  );
end;
$$;

grant execute on function public.cancel_match_request_atomic(uuid, uuid) to authenticated;
