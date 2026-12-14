-- Pastel Trip Planner (Supabase PostgreSQL Schema + RLS)
-- Run this in Supabase SQL Editor after enabling Google Auth provider.

create extension if not exists "pgcrypto";

-- 1. User Profiles (synced automatically from auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  avatar_url text not null default '',
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(coalesce(new.email, 'Traveler'), '@', 1)),
    coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
  )
  on conflict (id) do update set
    email = excluded.email,
    display_name = excluded.display_name,
    avatar_url = excluded.avatar_url,
    updated_at = now();
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. Trips
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  start_date date not null,
  end_date date not null,
  cover_url text,
  cover_gif_url text,
  invite_code text unique not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  currency text not null default 'THB',
  countries text[] not null default array['TH']::text[],
  created_at timestamptz not null default now()
);

-- 3. Trip Members
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'member')) default 'member',
  joined_at timestamptz not null default now(),
  unique(trip_id, user_id)
);

-- 4. Trip Join Requests
create table if not exists public.trip_requests (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'approved', 'rejected')) default 'pending',
  message text default '',
  created_at timestamptz not null default now(),
  unique(trip_id, user_id)
);

-- 5. Direct Email Invites (invitees join immediately upon login)
create table if not exists public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  invited_email text not null,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')) default 'pending',
  created_at timestamptz not null default now(),
  unique(trip_id, invited_email)
);

-- 6. Places
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  name text not null,
  category text not null default 'cafe',
  maps_url text not null default '',
  lat double precision not null,
  lng double precision not null,
  country_code text not null default 'TH',
  country_name text not null default 'Thailand',
  province_id text not null default '',
  province_name text not null default '',
  district_id text default '',
  district_name text default '',
  day_number integer,
  start_time text,
  end_time text,
  description text default '',
  attachment_urls text[] not null default array[]::text[],
  added_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 7. Place Votes
create table if not exists public.place_votes (
  place_id uuid not null references public.places(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (place_id, user_id)
);

-- 8. Expenses & Split
create table if not exists public.trip_expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  place_id uuid references public.places(id) on delete set null,
  title text not null,
  amount numeric(12,2) not null default 0,
  currency text not null default 'THB',
  paid_by uuid not null references public.profiles(id) on delete cascade,
  split_among uuid[] not null default array[]::uuid[],
  created_at timestamptz not null default now()
);

-- 9. Packing Checklist
create table if not exists public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  title text not null,
  category text not null default 'shared',
  is_checked boolean not null default false,
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Helper: check trip membership
create or replace function public.is_trip_member(_trip_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.trip_members
    where trip_id = _trip_id and user_id = auth.uid()
  );
$$ language sql security definer;

create or replace function public.is_trip_owner(_trip_id uuid)
returns boolean as $$
  select exists (
    select 1 from public.trips
    where id = _trip_id and owner_id = auth.uid()
  );
$$ language sql security definer;

-- Enable RLS
alter table public.profiles enable row level security;
alter table public.trips enable row level security;
alter table public.trip_members enable row level security;
alter table public.trip_requests enable row level security;
alter table public.trip_invites enable row level security;
alter table public.places enable row level security;
alter table public.place_votes enable row level security;
alter table public.trip_expenses enable row level security;
alter table public.packing_items enable row level security;

-- Basic policies
create policy "Profiles readable by authenticated users" on public.profiles
  for select to authenticated using (true);
create policy "Users update own profile" on public.profiles
  for update to authenticated using (id = auth.uid());

create policy "Trips visible to authenticated users (for invite preview & members)" on public.trips
  for select to authenticated using (true);
create policy "Authenticated users create trips" on public.trips
  for insert to authenticated with check (owner_id = auth.uid());
create policy "Owner updates trip" on public.trips
  for update to authenticated using (owner_id = auth.uid());
create policy "Owner deletes trip" on public.trips
  for delete to authenticated using (owner_id = auth.uid());

create policy "Members visible to members" on public.trip_members
  for select to authenticated using (public.is_trip_member(trip_id));
create policy "Owner or invitee inserts member" on public.trip_members
  for insert to authenticated with check (
    public.is_trip_owner(trip_id)
    or user_id = auth.uid()
  );
create policy "Owner removes member" on public.trip_members
  for delete to authenticated using (public.is_trip_owner(trip_id) or user_id = auth.uid());

create policy "Requests visible to requester and owner" on public.trip_requests
  for select to authenticated using (user_id = auth.uid() or public.is_trip_owner(trip_id));
create policy "Users create join request" on public.trip_requests
  for insert to authenticated with check (user_id = auth.uid());
create policy "Owner updates join request" on public.trip_requests
  for update to authenticated using (public.is_trip_owner(trip_id));

create policy "Invites visible to members & invitee" on public.trip_invites
  for select to authenticated using (
    public.is_trip_member(trip_id) or lower(invited_email) = lower(auth.jwt()->>'email')
  );
create policy "Members create invites" on public.trip_invites
  for insert to authenticated with check (public.is_trip_member(trip_id));
create policy "Invitee accepts invite" on public.trip_invites
  for update to authenticated using (lower(invited_email) = lower(auth.jwt()->>'email'));

create policy "Members full access places" on public.places
  for all to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "Members full access votes" on public.place_votes
  for all to authenticated using (
    exists (select 1 from public.places p where p.id = place_id and public.is_trip_member(p.trip_id))
  );
create policy "Members full access expenses" on public.trip_expenses
  for all to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
create policy "Members full access packing" on public.packing_items
  for all to authenticated using (public.is_trip_member(trip_id)) with check (public.is_trip_member(trip_id));
