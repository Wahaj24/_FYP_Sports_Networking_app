grant select, insert, update on public.chat_clears to authenticated;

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
