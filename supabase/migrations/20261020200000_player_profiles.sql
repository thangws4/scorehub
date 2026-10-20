-- Hồ sơ cầu thủ từ API-Football: ảnh, thể hình, sự nghiệp, thống kê theo mùa.
-- profile_at: lần lấy hồ sơ cơ bản (1 request, cho ảnh ở danh sách)
-- detail_at:  lần lấy sự nghiệp + thống kê mùa (2 request, khi có người mở trang cầu thủ)
create table public.player_profiles (
  player_id bigint primary key references public.players on delete cascade,
  apif_id bigint, -- null = đã tìm nhưng không thấy trên API-Football
  photo text,
  height text,
  weight text,
  birth_place text,
  season int,
  season_stats jsonb,
  career jsonb,
  profile_at timestamptz not null default now(),
  detail_at timestamptz
);
create index on public.player_profiles (apif_id);

alter table public.player_profiles enable row level security;
grant select on public.player_profiles to anon, authenticated;
grant all on public.player_profiles to service_role;
create policy "public read" on public.player_profiles for select using (true);
