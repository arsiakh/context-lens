begin;
-- One bounded sliding window per account. Only the function can read or change it.
create table public.analysis_windows (
  user_id uuid primary key references auth.users(id) on delete cascade,
  requests timestamptz[] not null default '{}'
);
alter table public.analysis_windows enable row level security;
revoke all on public.analysis_windows from public, anon, authenticated;

create function public.reserve_analysis() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  recent timestamptz[];
  checked_at timestamptz;
begin
  if caller is null then raise exception 'Sign in required' using errcode='42501'; end if;
  insert into public.analysis_windows(user_id) values(caller) on conflict do nothing;
  select requests into recent from public.analysis_windows where user_id = caller for update;
  checked_at := clock_timestamp();
  recent := array(select stamp from unnest(recent) as stamp
                  where stamp > checked_at - interval '1 hour' order by stamp);
  if cardinality(recent) >= 20 then
    return greatest(1, ceil(extract(epoch from (recent[1] + interval '1 hour' - checked_at)))::integer);
  end if;
  update public.analysis_windows set requests = array_append(recent, checked_at) where user_id = caller;
  return 0;
end;
$$;
revoke all on function public.reserve_analysis() from public, anon;
grant execute on function public.reserve_analysis() to authenticated;
commit;
