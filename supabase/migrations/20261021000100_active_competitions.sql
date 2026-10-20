-- Giải đang diễn ra: có trận từ 21 ngày trước đến 30 ngày tới (World Cup đã xong → không hiện).
-- 'VN' nếu ĐT Việt Nam có trận trong ±60 ngày.
create function public.active_competitions() returns setof text
language sql stable as $$
  select distinct competition_code from public.matches
  where utc_date between now() - interval '21 days' and now() + interval '30 days'
  union
  select 'VN' where exists (
    select 1 from public.matches
    where -140161 in (home_team_id, away_team_id)
      and utc_date between now() - interval '60 days' and now() + interval '60 days'
  )
$$;
grant execute on function public.active_competitions() to anon, authenticated;
