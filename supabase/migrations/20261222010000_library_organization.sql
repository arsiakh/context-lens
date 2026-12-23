-- Additive upgrade. Existing clients can still use upsert_book(text) and insert notes.
begin;
-- Some older, manually provisioned databases only check book_id. Enforce
-- ownership as well, just as the core migration does for new installations.
do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.notes'::regclass
                 and conname = 'notes_book_owner_fk') then
    create unique index if not exists books_id_user_idx on public.books(id,user_id);
    alter table public.notes add constraint notes_book_owner_fk
      foreign key (book_id,user_id) references public.books(id,user_id) on delete cascade;
  end if;
end;
$$;

alter table public.books
  add column author text,
  add column is_pinned boolean not null default false,
  add column sort_position integer,
  add column notes_sort_mode text not null default 'latest'
    check (notes_sort_mode in ('latest','oldest','alphabetical','custom')),
  add column last_passage_number integer not null default 0;

alter table public.notes
  add column title text check (title is null or btrim(title) <> ''),
  add column is_pinned boolean not null default false,
  add column sort_position integer,
  add column passage_number integer;

with numbered as (
  select id, row_number() over (partition by book_id order by created_at, id) as n
  from public.notes
)
update public.notes n set passage_number = numbered.n from numbered where n.id = numbered.id;

alter table public.notes alter column passage_number set not null,
  add constraint notes_book_number_unique unique (book_id, passage_number);

update public.books b set last_passage_number = x.last_number
from (select book_id, max(passage_number) last_number from public.notes group by book_id) x
where b.id = x.book_id;

-- The parent row lock serializes inserts, including those from older clients.
create function public.assign_passage_number() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if (new.passage_number, new.book_id) is distinct from (old.passage_number, old.book_id) then
      raise exception 'Passage numbers and parent books are fixed';
    end if;
    return new;
  end if;
  update public.books set last_passage_number = last_passage_number + 1
    where id = new.book_id and user_id = new.user_id
    returning last_passage_number into new.passage_number;
  if not found then raise exception 'Book unavailable' using errcode = '42501'; end if;
  return new;
end;
$$;
create trigger assign_passage_number before insert or update of passage_number, book_id
  on public.notes for each row execute function public.assign_passage_number();

create table public.library_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  books_sort_mode text not null default 'latest'
    check (books_sort_mode in ('latest','oldest','alphabetical','custom'))
);
alter table public.library_preferences enable row level security;
create policy library_preferences_own on public.library_preferences for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.library_preferences from public, anon;
grant select, insert, update on public.library_preferences to authenticated;

create view public.library_books with (security_invoker = true) as
  select b.id, b.user_id, b.title, b.author, b.created_at, b.is_pinned,
    b.sort_position, b.notes_sort_mode, count(n.id) as passage_count,
    max(n.created_at) as latest_passage_at
  from public.books b left join public.notes n on n.book_id = b.id and n.user_id = b.user_id
  where b.user_id = auth.uid() group by b.id;
revoke all on public.library_books from public, anon;
grant select on public.library_books to authenticated;

-- Preserve manual metadata, including a deliberately cleared author.
create function public.save_library_book(p_title text, p_author text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  insert into public.books as b (user_id,title,author)
    values (auth.uid(), btrim(p_title), nullif(btrim(p_author),''))
    on conflict (user_id, (lower(title))) do update set title = b.title
    returning id into v_id;
  return v_id;
end;
$$;

-- A null scope means the Library. A null array changes only the selected sort.
-- Reject stale, duplicate, or foreign IDs before committing any changes.
create function public.set_library_order(p_book_id uuid, p_mode text, p_ids uuid[])
returns void language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid := auth.uid(); changed integer; expected integer;
begin
  if owner_id is null then raise exception 'Sign in required' using errcode = '42501'; end if;
  if p_ids is not null and p_mode <> 'custom' then raise exception 'Invalid order'; end if;
  if p_book_id is null then
    insert into public.library_preferences(user_id,books_sort_mode) values (owner_id,p_mode)
      on conflict (user_id) do update set books_sort_mode = excluded.books_sort_mode;
    if p_ids is null then return; end if;
    select count(*) into expected from public.books where user_id = owner_id;
    update public.books b set sort_position = pos.ord
      from unnest(p_ids) with ordinality as pos(id,ord)
      where b.user_id = owner_id and b.id = pos.id;
    get diagnostics changed = row_count;
  else
    update public.books set notes_sort_mode = p_mode where user_id = owner_id and id = p_book_id;
    if not found then raise exception 'Book unavailable' using errcode = '42501'; end if;
    if p_ids is null then return; end if;
    select count(*) into expected from public.notes where user_id = owner_id and book_id = p_book_id;
    update public.notes n set sort_position = pos.ord
      from unnest(p_ids) with ordinality as pos(id,ord)
      where n.user_id = owner_id and n.book_id = p_book_id and n.id = pos.id;
    get diagnostics changed = row_count;
  end if;
  if changed <> expected or changed <> cardinality(p_ids) then
    raise exception 'Library changed. Refresh before reordering.';
  end if;
end;
$$;
revoke all on function public.save_library_book(text,text), public.set_library_order(uuid,text,uuid[]) from public, anon;
grant execute on function public.save_library_book(text,text), public.set_library_order(uuid,text,uuid[]) to authenticated;
commit;
