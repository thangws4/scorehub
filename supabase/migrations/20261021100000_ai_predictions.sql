-- Nhận định trước trận do Claude tạo (một bản / trận, tạo trước giờ bóng lăn, không sửa sau đó)
create table public.ai_predictions (
  match_id bigint primary key references public.matches on delete cascade,
  model text not null,
  home_goals int not null,
  away_goals int not null,
  p_home int not null, -- phần trăm, p_home + p_draw + p_away = 100
  p_draw int not null,
  p_away int not null,
  p_btts int not null, -- cả hai đội ghi bàn
  p_over25 int not null, -- trên 2,5 bàn
  confidence text not null check (confidence in ('low', 'medium', 'high')),
  factors jsonb not null default '[]',
  preview text not null,
  created_at timestamptz not null default now()
);

alter table public.ai_predictions enable row level security;
grant select on public.ai_predictions to anon, authenticated;
grant all on public.ai_predictions to service_role;
create policy "public read" on public.ai_predictions for select using (true);
