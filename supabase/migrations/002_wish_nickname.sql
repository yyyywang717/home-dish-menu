-- 愿望墙公开后，每条愿望需要带上许愿人昵称。
-- 在 Supabase SQL Editor 里执行一次即可（可重复执行）。

alter table public.wishes
  add column if not exists nickname text not null default '家里人';

-- 把已有愿望的昵称回填成各自资料里的昵称
update public.wishes w
set nickname = p.nickname
from public.profiles p
where p.id = w.user_id
  and (w.nickname is null or w.nickname = '家里人');

grant select, insert, update, delete on public.wishes to authenticated;
