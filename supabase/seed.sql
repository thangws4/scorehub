-- Dữ liệu mẫu để chạy thử khi chưa có FOOTBALL_DATA_API_KEY. Thời gian tính theo now().
insert into teams (id, name, short_name, crest, venue, founded) values
  (57, 'Arsenal FC', 'Arsenal', 'https://crests.football-data.org/57.png', 'Emirates Stadium', 1886),
  (65, 'Manchester City FC', 'Man City', 'https://crests.football-data.org/65.png', 'Etihad Stadium', 1880),
  (64, 'Liverpool FC', 'Liverpool', 'https://crests.football-data.org/64.png', 'Anfield', 1892),
  (61, 'Chelsea FC', 'Chelsea', 'https://crests.football-data.org/61.png', 'Stamford Bridge', 1905),
  (73, 'Tottenham Hotspur FC', 'Tottenham', 'https://crests.football-data.org/73.png', 'Tottenham Hotspur Stadium', 1882),
  (66, 'Manchester United FC', 'Man United', 'https://crests.football-data.org/66.png', 'Old Trafford', 1878),
  (67, 'Newcastle United FC', 'Newcastle', 'https://crests.football-data.org/67.png', 'St. James'' Park', 1892),
  (58, 'Aston Villa FC', 'Aston Villa', 'https://crests.football-data.org/58.png', 'Villa Park', 1872),
  (86, 'Real Madrid CF', 'Real Madrid', 'https://crests.football-data.org/86.png', 'Santiago Bernabéu', 1902),
  (81, 'FC Barcelona', 'Barça', 'https://crests.football-data.org/81.png', 'Spotify Camp Nou', 1899),
  (78, 'Club Atlético de Madrid', 'Atleti', 'https://crests.football-data.org/78.png', 'Metropolitano', 1903),
  (77, 'Athletic Club', 'Athletic', 'https://crests.football-data.org/77.png', 'San Mamés', 1898),
  (94, 'Villarreal CF', 'Villarreal', 'https://crests.football-data.org/94.png', 'Estadio de la Cerámica', 1923),
  (90, 'Real Betis Balompié', 'Betis', 'https://crests.football-data.org/90.png', 'Estadio La Cartuja', 1907);

insert into players (id, team_id, name, position, date_of_birth, nationality, goals, assists) values
  (100001, 57, 'Bukayo Saka', 'Right Winger', '2001-09-05', 'England', 5, 4),
  (100002, 57, 'Martin Ødegaard', 'Attacking Midfield', '1998-12-17', 'Norway', 2, 5),
  (100003, 57, 'William Saliba', 'Centre-Back', '2001-03-24', 'France', 1, 0),
  (100004, 57, 'David Raya', 'Goalkeeper', '1995-09-15', 'Spain', 0, 0),
  (100005, 65, 'Erling Haaland', 'Centre-Forward', '2000-07-21', 'Norway', 11, 2),
  (100006, 65, 'Phil Foden', 'Attacking Midfield', '2000-05-28', 'England', 3, 3),
  (100007, 64, 'Mohamed Salah', 'Right Winger', '1992-06-15', 'Egypt', 7, 5),
  (100008, 64, 'Virgil van Dijk', 'Centre-Back', '1991-07-08', 'Netherlands', 1, 1),
  (100009, 61, 'Cole Palmer', 'Attacking Midfield', '2002-05-06', 'England', 6, 3),
  (100010, 66, 'Bruno Fernandes', 'Attacking Midfield', '1994-09-08', 'Portugal', 3, 4),
  (100011, 58, 'Ollie Watkins', 'Centre-Forward', '1995-12-30', 'England', 4, 2),
  (100012, 67, 'Bruno Guimarães', 'Central Midfield', '1997-11-16', 'Brazil', 2, 3),
  (100013, 73, 'Dominic Solanke', 'Centre-Forward', '1997-09-14', 'England', 3, 1),
  (100014, 86, 'Kylian Mbappé', 'Centre-Forward', '1998-12-20', 'France', 9, 2),
  (100015, 86, 'Vinícius Júnior', 'Left Winger', '2000-07-12', 'Brazil', 4, 4),
  (100016, 81, 'Lamine Yamal', 'Right Winger', '2007-07-13', 'Spain', 5, 6),
  (100017, 81, 'Robert Lewandowski', 'Centre-Forward', '1988-08-21', 'Poland', 7, 1),
  (100018, 78, 'Julián Álvarez', 'Centre-Forward', '2000-01-31', 'Argentina', 6, 2);

insert into matches (id, competition, competition_code, utc_date, status, home_team_id, away_team_id, home_team, away_team, home_crest, away_crest, home_score, away_score)
select v.id, v.comp, v.code, now() + v.at, v.status, v.h, v.a, h.short_name, a.short_name, h.crest, a.crest, v.hs, v.as_
from (values
  -- Premier League: đã đá
  (1, 'Premier League', 'PL', interval '-35 days', 'FINISHED', 57, 61, 2, 1),
  (2, 'Premier League', 'PL', interval '-35 days', 'FINISHED', 65, 73, 3, 1),
  (3, 'Premier League', 'PL', interval '-34 days', 'FINISHED', 64, 66, 2, 2),
  (4, 'Premier League', 'PL', interval '-34 days', 'FINISHED', 67, 58, 1, 0),
  (5, 'Premier League', 'PL', interval '-28 days', 'FINISHED', 61, 65, 1, 1),
  (6, 'Premier League', 'PL', interval '-28 days', 'FINISHED', 73, 57, 0, 2),
  (7, 'Premier League', 'PL', interval '-27 days', 'FINISHED', 66, 67, 1, 3),
  (8, 'Premier League', 'PL', interval '-27 days', 'FINISHED', 58, 64, 1, 2),
  (9, 'Premier League', 'PL', interval '-21 days', 'FINISHED', 57, 66, 3, 0),
  (10, 'Premier League', 'PL', interval '-21 days', 'FINISHED', 65, 58, 2, 0),
  (11, 'Premier League', 'PL', interval '-20 days', 'FINISHED', 64, 61, 1, 0),
  (12, 'Premier League', 'PL', interval '-20 days', 'FINISHED', 67, 73, 2, 2),
  (13, 'Premier League', 'PL', interval '-14 days', 'FINISHED', 61, 67, 2, 0),
  (14, 'Premier League', 'PL', interval '-14 days', 'FINISHED', 58, 57, 1, 1),
  (15, 'Premier League', 'PL', interval '-13 days', 'FINISHED', 66, 65, 0, 2),
  (16, 'Premier League', 'PL', interval '-13 days', 'FINISHED', 73, 64, 1, 3),
  (17, 'Premier League', 'PL', interval '-7 days', 'FINISHED', 57, 64, 1, 1),
  (18, 'Premier League', 'PL', interval '-7 days', 'FINISHED', 65, 67, 4, 1),
  (19, 'Premier League', 'PL', interval '-6 days', 'FINISHED', 61, 73, 3, 2),
  (20, 'Premier League', 'PL', interval '-6 days', 'FINISHED', 58, 66, 2, 0),
  -- Premier League: hôm nay / ngày mai (21, 24 được chuyển sang đang đá / đã đá bên dưới)
  (21, 'Premier League', 'PL', interval '-40 minutes', 'TIMED', 65, 57, null, null),
  (22, 'Premier League', 'PL', interval '2 hours', 'TIMED', 64, 67, null, null),
  (23, 'Premier League', 'PL', interval '4 hours', 'TIMED', 61, 66, null, null),
  (24, 'Premier League', 'PL', interval '-3 hours', 'TIMED', 73, 58, null, null),
  (25, 'Premier League', 'PL', interval '1 day', 'TIMED', 57, 67, null, null),
  (26, 'Premier League', 'PL', interval '1 day 2 hours', 'TIMED', 66, 64, null, null),
  -- La Liga
  (31, 'Primera Division', 'PD', interval '-30 days', 'FINISHED', 86, 81, 2, 1),
  (32, 'Primera Division', 'PD', interval '-30 days', 'FINISHED', 78, 94, 3, 0),
  (33, 'Primera Division', 'PD', interval '-29 days', 'FINISHED', 77, 90, 1, 1),
  (34, 'Primera Division', 'PD', interval '-23 days', 'FINISHED', 81, 78, 2, 2),
  (35, 'Primera Division', 'PD', interval '-23 days', 'FINISHED', 94, 77, 1, 0),
  (36, 'Primera Division', 'PD', interval '-22 days', 'FINISHED', 90, 86, 0, 2),
  (37, 'Primera Division', 'PD', interval '-16 days', 'FINISHED', 78, 86, 1, 0),
  (38, 'Primera Division', 'PD', interval '-16 days', 'FINISHED', 77, 81, 0, 1),
  (39, 'Primera Division', 'PD', interval '-15 days', 'FINISHED', 94, 90, 1, 1),
  (40, 'Primera Division', 'PD', interval '-9 days', 'FINISHED', 86, 77, 2, 0),
  (41, 'Primera Division', 'PD', interval '-9 days', 'FINISHED', 81, 94, 3, 1),
  (42, 'Primera Division', 'PD', interval '-8 days', 'FINISHED', 90, 78, 1, 2),
  (43, 'Primera Division', 'PD', interval '3 hours', 'TIMED', 86, 78, null, null),
  (44, 'Primera Division', 'PD', interval '5 hours', 'TIMED', 81, 90, null, null),
  (45, 'Primera Division', 'PD', interval '1 day', 'TIMED', 77, 94, null, null),
  -- C1 / C2 / C3
  (51, 'UEFA Champions League', 'CL', interval '-7 days', 'FINISHED', 57, 81, 2, 1),
  (52, 'UEFA Champions League', 'CL', interval '-7 days', 'FINISHED', 86, 64, 1, 1),
  (53, 'UEFA Champions League', 'CL', interval '1 day 5 hours', 'TIMED', 86, 65, null, null),
  (54, 'UEFA Champions League', 'CL', interval '1 day 5 hours', 'TIMED', 64, 57, null, null),
  (55, 'UEFA Europa League', 'EL', interval '2 days 5 hours', 'TIMED', 73, 90, null, null),
  (56, 'UEFA Conference League', 'UECL', interval '2 days 3 hours', 'TIMED', 58, 94, null, null)
) as v(id, comp, code, at, status, h, a, hs, as_)
join teams h on h.id = v.h
join teams a on a.id = v.a;

-- ĐT Việt Nam (dữ liệu thật từ TheSportsDB, id lưu âm)
insert into teams (id, name, short_name, crest) values
  (-140161, 'Vietnam', 'Việt Nam', 'https://r2.thesportsdb.com/images/media/team/badge/i18iu41597944056.png'),
  (-140141, 'Pakistan', 'Pakistan', 'https://r2.thesportsdb.com/images/media/team/badge/0iri471776184809.png');
insert into matches (id, competition, competition_code, utc_date, status, home_team_id, away_team_id, home_team, away_team, home_crest, away_crest, home_score, away_score)
select -2610121, 'FIFA ASEAN Cup', 'TSDB5960', '2026-10-02T09:00:00Z', 'FINISHED', h.id, a.id, h.short_name, a.short_name, h.crest, a.crest, 4, 2
from teams h, teams a where h.id = -140161 and a.id = -140141;

-- Tính dự đoán trước giờ bóng lăn, rồi mới cho trận 21 đang đá và trận 24 kết thúc
select refresh_predictions();
update matches set status = 'IN_PLAY', home_score = 1, away_score = 1 where id = 21;
update matches set status = 'FINISHED', home_score = 0, away_score = 1 where id = 24;
