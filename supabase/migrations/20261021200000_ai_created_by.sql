-- Nhận định AI do người dùng bấm nút tạo: lưu ai tạo để giới hạn số lần/ngày
alter table public.ai_predictions add column created_by uuid references auth.users on delete set null;
create index on public.ai_predictions (created_by, created_at);
create index on public.ai_predictions (created_at);
