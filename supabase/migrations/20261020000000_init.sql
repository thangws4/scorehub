-- Dữ liệu bóng đá (đồng bộ từ football-data.org qua /api/sync)
create table public.teams (
  id bigint primary key,
  name text not null,
  short_name text,
  crest text,
  venue text,
  founded int,
  coach text,
  website text
);

create table public.players (
  id bigint primary key,
  team_id bigint references public.teams on delete set null,
  name text not null,
  position text,
  date_of_birth date,
  nationality text,
  goals int not null default 0,
  assists int not null default 0
);
create index on public.players (team_id);
create index on public.players (goals desc);

create table public.matches (
  id bigint primary key,
  competition text not null,
  competition_code text not null,
  utc_date timestamptz not null,
  status text not null, -- SCHEDULED | TIMED | IN_PLAY | PAUSED | FINISHED | POSTPONED | ...
  home_team_id bigint not null,
  away_team_id bigint not null,
  home_team text not null,
  away_team text not null,
  home_crest text,
  away_crest text,
  home_score int,
  away_score int,
  -- Số bàn kỳ vọng (λ Poisson), chốt lại khi trận bắt đầu
  xg_home real,
  xg_away real
);
create index on public.matches (utc_date);
create index on public.matches (home_team_id);
create index on public.matches (away_team_id);

-- Dữ liệu người dùng (anonymous auth)
create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  team_id bigint not null references public.teams on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, team_id)
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  match_id bigint not null references public.matches on delete cascade,
  title text not null,
  body text not null,
  read boolean not null default false,
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (id) where not pushed;

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  subscription jsonb not null
);

-- Quyền truy cập
alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.favorites enable row level security;
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

grant select on public.teams, public.players, public.matches to anon, authenticated;
grant select, insert, delete on public.favorites to authenticated;
grant select, update, delete on public.notifications to authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on all tables in schema public to service_role;

create policy "public read" on public.teams for select using (true);
create policy "public read" on public.players for select using (true);
create policy "public read" on public.matches for select using (true);
create policy "own rows" on public.favorites for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.notifications for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

alter publication supabase_realtime add table public.matches, public.notifications;

-- Dự đoán: mô hình Poisson tấn công/phòng ngự theo sân nhà/sân khách.
-- λ_nhà = (bàn ghi/trận sân nhà của đội nhà) × (bàn thủng/trận sân khách của đội khách) / TB bàn sân nhà của giải.
-- Mỗi chỉ số được "kéo" về trung bình giải bằng 3 trận ảo để đội ít dữ liệu không bị lệch.
create function public.refresh_predictions() returns void language sql as $$
  with fin as (
    select competition_code, home_team_id, away_team_id, home_score, away_score
    from public.matches where status = 'FINISHED' and home_score is not null
  ),
  lg as (select competition_code, avg(home_score) h, avg(away_score) a from fin group by 1),
  hs as (select competition_code, home_team_id team, count(*) n, sum(home_score) gf, sum(away_score) ga from fin group by 1, 2),
  aw as (select competition_code, away_team_id team, count(*) n, sum(away_score) gf, sum(home_score) ga from fin group by 1, 2),
  p as (
    select m.id,
      coalesce(nullif(lg.h, 0), 1.5) h, coalesce(nullif(lg.a, 0), 1.2) a,
      coalesce(hs.n, 0) hn, coalesce(hs.gf, 0) hgf, coalesce(hs.ga, 0) hga,
      coalesce(aw.n, 0) an, coalesce(aw.gf, 0) agf, coalesce(aw.ga, 0) aga
    from public.matches m
    left join lg on lg.competition_code = m.competition_code
    left join hs on hs.competition_code = m.competition_code and hs.team = m.home_team_id
    left join aw on aw.competition_code = m.competition_code and aw.team = m.away_team_id
    where m.status in ('SCHEDULED', 'TIMED')
  )
  update public.matches m set
    xg_home = (hgf + 3 * h) / (hn + 3) * (aga + 3 * h) / (an + 3) / h,
    xg_away = (agf + 3 * a) / (an + 3) * (hga + 3 * a) / (hn + 3) / a
  from p where p.id = m.id;
$$;
revoke execute on function public.refresh_predictions() from public, anon, authenticated;

-- Thông báo cho người theo dõi đội khi trận bắt đầu / có bàn thắng / hết hiệp / kết thúc
create function public.notify_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  t := case
    when new.status = 'FINISHED' and old.status <> 'FINISHED' then 'Kết thúc'
    when new.status = 'IN_PLAY' and old.status in ('SCHEDULED', 'TIMED') then 'Bắt đầu'
    when new.status = 'PAUSED' and old.status = 'IN_PLAY' then 'Hết hiệp 1'
    when new.status in ('IN_PLAY', 'PAUSED', 'EXTRA_TIME', 'PENALTY_SHOOTOUT', 'LIVE')
      and (coalesce(new.home_score, 0), coalesce(new.away_score, 0))
          is distinct from (coalesce(old.home_score, 0), coalesce(old.away_score, 0)) then 'VÀO!'
  end;
  if t is null then return new; end if;

  insert into notifications (user_id, match_id, title, body)
  select distinct f.user_id, new.id, t || ' · ' || new.competition,
    format('%s %s - %s %s', new.home_team, coalesce(new.home_score, 0), coalesce(new.away_score, 0), new.away_team)
  from favorites f where f.team_id in (new.home_team_id, new.away_team_id);
  return new;
end $$;
revoke execute on function public.notify_match_change() from public, anon, authenticated;

create trigger match_change after update on public.matches for each row
when (old.status is distinct from new.status
   or old.home_score is distinct from new.home_score
   or old.away_score is distinct from new.away_score)
execute function public.notify_match_change();
