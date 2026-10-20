-- Bảng xếp hạng (football-data /competitions/{code}/standings)
create table public.standings (
  competition_code text not null,
  group_name text not null default '', -- WC: "Group A"…; giải VĐQG/C1 chỉ có 1 bảng
  position int not null,
  team_id bigint not null references public.teams on delete cascade,
  played int not null,
  won int not null,
  draw int not null,
  lost int not null,
  goals_for int not null,
  goals_against int not null,
  points int not null,
  primary key (competition_code, group_name, team_id)
);
create index on public.standings (team_id);

-- Chi tiết trận từ API-Football: đội hình, diễn biến, thống kê, điểm cầu thủ (cập nhật trong trận)
alter table public.matches add column apif_id bigint;

create table public.match_details (
  match_id bigint primary key references public.matches on delete cascade,
  elapsed int,
  events jsonb not null default '[]',
  lineups jsonb,
  statistics jsonb not null default '[]',
  players jsonb,
  updated_at timestamptz not null default now()
);

alter table public.standings enable row level security;
alter table public.match_details enable row level security;
grant select on public.standings, public.match_details to anon, authenticated;
grant all on public.standings, public.match_details to service_role;
create policy "public read" on public.standings for select using (true);
create policy "public read" on public.match_details for select using (true);

alter publication supabase_realtime add table public.match_details;
