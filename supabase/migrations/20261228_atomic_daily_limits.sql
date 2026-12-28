-- Atomically enforce character credits and daily generation limits for one account.
drop function if exists public.consume_credits(uuid,int,text,text,text);
create or replace function public.consume_credits(p_user uuid, p_chars int, p_voice_id text, p_voice_name text, p_text text, p_daily_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare
  bal int;
  used_today int;
begin
  select credits into bal from public.profiles where id = p_user for update;
  if bal is null or bal < p_chars then return -1; end if;

  if p_daily_limit is not null then
    select coalesce(sum(chars), 0)::int into used_today
    from public.generations
    where user_id = p_user
      and created_at >= (date_trunc('day', now() at time zone 'UTC') at time zone 'UTC');
    if used_today + p_chars > p_daily_limit then return -2; end if;
  end if;

  update public.profiles set credits = credits - p_chars where id = p_user returning credits into bal;
  insert into public.generations (user_id, voice_id, voice_name, chars, text)
  values (p_user, p_voice_id, p_voice_name, p_chars, left(p_text, 500));
  return bal;
end $$;
revoke all on function public.consume_credits(uuid,int,text,text,text,int) from public, anon, authenticated;
grant execute on function public.consume_credits(uuid,int,text,text,text,int) to service_role;

