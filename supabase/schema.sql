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

create or replace function public.consume_credits(p_user uuid, p_chars int, p_voice_id text, p_voice_name text, p_text text)
returns int language plpgsql security definer set search_path = public as $$
declare bal int;
begin
  update public.profiles set credits = credits - p_chars where id = p_user and credits >= p_chars returning credits into bal;
  if bal is null then return -1; end if;
  insert into public.generations (user_id, voice_id, voice_name, chars, text) values (p_user, p_voice_id, p_voice_name, p_chars, left(p_text, 500));
  return bal;
end $$;
revoke all on function public.consume_credits(uuid,int,text,text,text) from public, anon, authenticated;
grant execute on function public.consume_credits(uuid,int,text,text,text) to service_role;
