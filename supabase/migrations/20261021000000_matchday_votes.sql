-- Vòng đấu (cho trang giải: lịch theo vòng, đội hình tiêu biểu của vòng)
alter table public.matches add column matchday int;
create index on public.matches (competition_code, matchday);

-- Bình chọn "Ai sẽ thắng?" của người xem: mỗi người 1 phiếu / trận, đổi được trước giờ bóng lăn
create table public.match_votes (
  match_id bigint not null references public.matches on delete cascade,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  choice text not null check (choice in ('H', 'D', 'A')),
  created_at timestamptz not null default now(),
  primary key (match_id, user_id)
);
alter table public.match_votes enable row level security;
grant select, insert, update, delete on public.match_votes to authenticated;
grant all on public.match_votes to service_role;
create policy "own vote" on public.match_votes for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.matches m where m.id = match_id and m.status in ('SCHEDULED', 'TIMED'))
  );

-- Tổng phiếu công khai (không lộ ai bầu gì)
create function public.vote_counts(mid bigint) returns table (choice text, n bigint)
language sql stable security definer set search_path = public as $$
  select choice, count(*) from match_votes where match_id = mid group by choice
$$;
grant execute on function public.vote_counts(bigint) to anon, authenticated;

-- Tìm kiếm không phân biệt dấu: "atletico" tìm ra "Atlético", "odegaard" tìm ra "Ødegaard"
create extension if not exists unaccent with schema extensions;
create function public.search_all(q text) returns table (kind text, id bigint, name text, sub text, image text)
language sql stable security definer set search_path = public, extensions as $$
  with term as (select '%' || unaccent(lower(trim(q))) || '%' as t)
  (select 'team', t.id, t.name, t.venue, t.crest from teams t, term
    where unaccent(lower(t.name)) like term.t or unaccent(lower(coalesce(t.short_name, ''))) like term.t
    order by length(t.name) limit 8)
  union all
  (select 'player', p.id, p.name, tm.short_name, pp.photo from players p
    left join teams tm on tm.id = p.team_id
    left join player_profiles pp on pp.player_id = p.id, term
    where unaccent(lower(p.name)) like term.t
    order by p.goals desc, p.name limit 12)
$$;
grant execute on function public.search_all(text) to anon, authenticated;
