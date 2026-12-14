-- ============================================================
-- BẦU TRỜI BÍ MẬT — Thiết lập bảng dữ liệu chung trên Supabase
-- Copy toàn bộ dán vào Supabase -> SQL Editor -> Run
-- ============================================================

create table if not exists public.stars (
  id uuid primary key default gen_random_uuid(),
  mood text not null check (mood in ('hope', 'sad', 'love', 'secret')),
  text text not null check (char_length(text) between 4 and 250),
  author text not null default 'Ẩn danh' check (char_length(author) <= 32),
  hugs integer not null default 1,
  x double precision not null,
  y double precision not null,
  z double precision not null,
  created_at timestamptz not null default now()
);

-- Cấp quyền truy cập Data API cho khách (anon) và người dùng (authenticated)
grant usage on schema public to anon, authenticated;
grant select, insert on public.stars to anon, authenticated;

-- Bật Row Level Security (RLS)
alter table public.stars enable row level security;

-- Ai cũng có thể xem tất cả các ngôi sao
drop policy if exists "Public read stars" on public.stars;
create policy "Public read stars"
  on public.stars for select
  to anon, authenticated
  using (true);

-- Ai cũng có thể thả ngôi sao mới
drop policy if exists "Public insert stars" on public.stars;
create policy "Public insert stars"
  on public.stars for insert
  to anon, authenticated
  with check (char_length(text) between 4 and 250);

-- Hàm tăng lượt "Gửi một cái ôm" an toàn
create or replace function public.increment_star_hug(star_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_hugs integer;
begin
  update public.stars
  set hugs = hugs + 1
  where id = star_id
  returning hugs into new_hugs;
  return new_hugs;
end;
$$;

grant execute on function public.increment_star_hug(uuid) to anon, authenticated;

-- Bật Realtime để khi người khác thả sao, sao bay lên ngay lập tức trên màn hình bạn
alter publication supabase_realtime add table public.stars;

-- ============================================================
-- Bảng lời nhắn nhủ / bình luận động viên cho từng ngôi sao
-- ============================================================
create table if not exists public.star_comments (
  id uuid primary key default gen_random_uuid(),
  star_id text not null,
  text text not null check (char_length(text) between 2 and 180),
  author text not null default 'Người lạ dịu dàng' check (char_length(author) <= 32),
  created_at timestamptz not null default now()
);

create index if not exists idx_star_comments_star_id on public.star_comments (star_id, created_at);

grant select, insert on public.star_comments to anon, authenticated;

alter table public.star_comments enable row level security;

drop policy if exists "Public read star_comments" on public.star_comments;
create policy "Public read star_comments"
  on public.star_comments for select
  to anon, authenticated
  using (true);

drop policy if exists "Public insert star_comments" on public.star_comments;
create policy "Public insert star_comments"
  on public.star_comments for insert
  to anon, authenticated
  with check (char_length(text) between 2 and 180);

alter publication supabase_realtime add table public.star_comments;
