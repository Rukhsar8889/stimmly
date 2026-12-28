create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  plan text not null default 'free' check (plan in ('free','basic','premium','enterprise')),
  credits integer not null default 0 check (credits >= 0),
  stripe_customer_id text unique,
  created_at timestamptz not null default now()
);
create table if not exists public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  voice_id text not null, voice_name text, chars integer not null, text text,
  created_at timestamptz not null default now()
);
create index if not exists generations_user_idx on public.generations(user_id, created_at desc);
create table if not exists public.cloned_voices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  voice_id text not null unique, name text not null,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.generations enable row level security;
alter table public.cloned_voices enable row level security;
create policy "own profile read" on public.profiles for select using (auth.uid() = id);
create policy "own generations read" on public.generations for select using (auth.uid() = user_id);
create policy "own voices read" on public.cloned_voices for select using (auth.uid() = user_id);
-- No insert/update policies: all writes go through the service role (API routes / webhook).

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, credits) values (new.id, new.email, 1000); -- 1,000 free trial characters
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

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
