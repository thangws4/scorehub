# ⚽ ScoreHub

Tỉ số bóng đá trực tiếp + dự đoán tỉ số, viết bằng **Next.js 16** (App Router, Cache Components) và **Supabase** (Postgres, Realtime, Anonymous Auth).

| Tính năng | Cách làm |
|---|---|
| Tỉ số trực tiếp | `/api/sync` đồng bộ vào bảng `matches` → trình duyệt nhận thay đổi qua Supabase Realtime |
| Giải đấu | Ngoại hạng Anh, La Liga, Serie A, Bundesliga, Ligue 1, **C1**, **World Cup** (football-data.org) · **C2**, **C3**, **ĐT Việt Nam** (TheSportsDB) |
| Nhận định AI | LLM qua chuẩn OpenAI-compatible: mặc định Google Gemini (`gemini-3.8-flash`, gói miễn phí), đổi sang Groq/OpenRouter bằng `AI_BASE_URL` + `AI_MODEL`; hoặc Claude nếu chỉ đặt `ANTHROPIC_API_KEY`. Model đọc hồ sơ số liệu từ DB (BXH, phong độ, sân nhà/khách, đối đầu, vua phá lưới, mốc Poisson, tin tức) và trả JSON đúng schema: tỉ số, xác suất 1X2, cả hai đội ghi bàn, trên 2,5 bàn, yếu tố then chốt, nhận định tiếng Việt. Mỗi trận một lần, trong 36 giờ trước giờ bóng lăn. Xem thử hồ sơ: `npm run sync -- "source=ai&dry=1"` |
| Dự đoán tỉ số | Mô hình Poisson tấn công/phòng ngự sân nhà–khách (hàm SQL `refresh_predictions`), chốt khi trận bắt đầu → so được dự đoán với kết quả |
| Yêu thích | Theo dõi đội bằng tài khoản ẩn danh (không cần đăng ký) |
| Thông báo | Trigger `notify_match_change` tạo thông báo (bắt đầu, bàn thắng, hết hiệp 1, kết thúc) → toast realtime + **Web Push** khi đã đóng tab |
| Tin tức / chuyển nhượng | RSS VnExpress, Thanh Niên, Tuổi Trẻ, Dân Trí (cache vài phút); lọc chuyển nhượng theo từ khoá |
| Cầu thủ | Ảnh, hồ sơ, thống kê sự nghiệp theo mùa và giải (tổng mùa, tổng sự nghiệp, điểm TB có trọng số), các trận có số liệu cá nhân, các CLB đã khoác áo (API-Football) |
| Số liệu trận | Chấm điểm + sút, chuyền, chuyền quyết định, tắc/cắt bóng, tranh chấp, rê bóng, cứu thua của từng cầu thủ; người dẫn đầu từng chỉ số |
| Giải đấu | Trang giải: lịch theo vòng, BXH, vua phá lưới, đội hình tiêu biểu của vòng; bộ chọn giải nhóm theo khu vực, chỉ hiện giải đang diễn ra |
| Tìm kiếm, bình chọn | Tìm đội/cầu thủ/giải không cần dấu (`search_all` + unaccent); bình chọn "Ai sẽ thắng?" 1 phiếu/người (RLS) |
| Bảng xếp hạng | football-data `/standings` (5 giải VĐQG, C1, các bảng World Cup) + phong độ 5 trận tính từ kết quả |
| Đội hình ra sân, diễn biến, thống kê, **điểm cầu thủ realtime** | API-Football → bảng `match_details` → Realtime; sơ đồ sân theo `grid` của API, thang màu điểm kiểu Sofascore |

## Chạy local

Cần Node 22+, Docker, Supabase CLI.

```bash
npm install
npx supabase start          # Postgres + Realtime + Auth local, tự chạy migration + seed mẫu
cp .env.example .env.local  # điền key từ `npx supabase status -o env`, VAPID từ `npx web-push generate-vapid-keys`
npm run dev                 # http://localhost:3000
npm test                    # test mô hình dự đoán, parser RSS, ghép trận API-Football
```

Seed (`supabase/seed.sql`) là **dữ liệu mẫu** tính theo giờ hiện tại để có trận đang đá/sắp đá; `npx supabase db reset` để tạo lại.

Đồng bộ dữ liệu thật thủ công:

```bash
npm run sync                      # tỉ số hôm qua → mai
npm run sync -- competition=PL    # cả mùa + đội hình + vua phá lưới + BXH (PL, PD, SA, BL1, FL1, CL, WC)
npm run sync -- source=tsdb       # C2, C3, MLS, Saudi Pro League, cúp Anh & Tây Ban Nha, ĐT Việt Nam
npm run sync -- source=standings  # bảng xếp hạng các giải đang diễn ra
npm run sync -- source=details    # đội hình, diễn biến, thống kê, điểm cầu thủ (cần APIFOOTBALL_KEY)
npm run sync -- source=profiles   # ảnh + hồ sơ cho cầu thủ ghi nhiều bàn (cần APIFOOTBALL_KEY)
```

Mỗi lệnh `competition=` tốn 4 request; gói miễn phí giới hạn 10 request/phút. Dev server chạy cổng khác thì đặt `SITE` (PowerShell: `$env:SITE="http://localhost:3001"`).

## Nguồn dữ liệu & giới hạn

- **football-data.org** (gói miễn phí): 5 giải VĐQG, C1, World Cup; 10 request/phút. C2/C3 cần gói trả phí của họ.
- **TheSportsDB**: key `123` là key thử nghiệm — chỉ trả vài trận mỗi truy vấn. Dùng key Patreon (`THESPORTSDB_KEY`) để có đủ lịch C2, C3, ĐT Việt Nam.
- **API-Football** gói Free (đã kiểm tra 20/10/2026): 100 request/ngày, có mùa hiện tại nhưng **chỉ truy vấn được hôm qua → ngày mai** và **không có tham số `ids`** → 1 request/trận. Mỗi lần chạy tốn 1 request ghép trận + 1 request/trận; **không gọi API khi không có trận đang/sắp/vừa đá**. Khi nhiều trận cùng lúc, ưu tiên trận đang đá và trận nhiều người theo dõi, tối đa `APIFOOTBALL_MAX_PER_RUN` trận/lần (gói Free nên đặt 3 và cron 10 phút). Gói trả phí: đặt `APIFOOTBALL_BATCH=1` (20 trận/request) và cron mỗi phút.
- Trận của football-data được ghép với API-Football theo giờ bóng lăn (±15 phút) + tên đội (`lib/apif.ts`); trận từ TheSportsDB dùng sẵn `idAPIfootball`.
- ID của TheSportsDB lưu **âm** để không trùng football-data, nên cùng một CLB ở hai nguồn là hai đội khác nhau.

## Triển khai

1. Tạo project Supabase → chạy `npx supabase link` rồi `npx supabase db push`.
2. Supabase Dashboard → Authentication → bật **Anonymous sign-ins** (nên bật thêm CAPTCHA để chống spam).
3. Deploy lên Vercel (hoặc bất kỳ nơi nào chạy Next.js), khai báo các biến trong `.env.example`.
4. Lên lịch đồng bộ bằng `pg_cron` + `pg_net` trong Supabase (SQL Editor). Thay `<SITE>` và `<CRON_SECRET>`:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function sync(path text) returns void language sql as $$
  select net.http_get('https://<SITE>/api/sync' || path,
    headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>'),
    timeout_milliseconds := 60000);
$$;

select cron.schedule('sync-live', '* * * * *', $$ select sync('') $$);
select cron.schedule('sync-tsdb', '*/10 * * * *', $$ select sync('?source=tsdb') $$);
-- API-Football gói Free: 10 phút/lần (+ APIFOOTBALL_MAX_PER_RUN=3); gói trả phí: '* * * * *'
select cron.schedule('sync-standings', '5 * * * *', $$ select sync('?source=standings') $$);
select cron.schedule('sync-ai', '25 * * * *', $$ select public.sync('?source=ai') $$); -- cần ANTHROPIC_API_KEY
select cron.schedule('sync-profiles', '15 * * * *', $$ select sync('?source=profiles') $$);
select cron.schedule('sync-details', '*/10 * * * *', $$ select sync('?source=details') $$);
-- mỗi giải 1 lần/ngày, lệch phút để không vượt 10 request/phút
select cron.schedule('sync-' || c, (i * 2) || ' 3 * * *', format($$ select sync('?competition=%s') $$, c))
from unnest(array['PL','PD','SA','BL1','FL1','CL','WC']) with ordinality as t(c, i);
```

## Cấu trúc

```
app/
  page.tsx               tỉ số theo ngày + lọc giải (C1, C2, C3, WC, ĐT Việt Nam…)
  match/[id]             chi tiết trận, dự đoán, đội hình, diễn biến, thống kê, điểm cầu thủ, đối đầu
  standings              bảng xếp hạng + phong độ
  team/[id]              thông tin đội, lịch, đội hình, nút theo dõi
  player/[id], players   cầu thủ, vua phá lưới, tìm kiếm
  news                   tin thể thao / chuyển nhượng (RSS)
  favorites, notifications
  api/sync/route.ts      đồng bộ football-data + TheSportsDB + API-Football, gửi Web Push
components/              live.tsx (Realtime), details.tsx (chi tiết trận), user.tsx (yêu thích, chuông, push), ui.tsx
lib/                     supabase.ts, predict.ts, news.ts, apif.ts (+ *.test.ts)
supabase/migrations      schema, RLS, refresh_predictions, trigger thông báo
public/sw.js             service worker nhận push
```
