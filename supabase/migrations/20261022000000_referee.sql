-- Trọng tài chính (football-data) để tính xu hướng của trọng tài cho nhận định AI
alter table public.matches add column referee text;
create index on public.matches (referee) where referee is not null;
