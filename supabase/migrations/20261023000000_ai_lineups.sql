-- Nhận định được tạo lại một lần khi đã công bố đội hình xuất phát; giữ tỉ số/xác suất của bản trước để so sánh
alter table public.ai_predictions
  add column with_lineups boolean not null default false,
  add column previous jsonb;
