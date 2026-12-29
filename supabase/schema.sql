-- VOXSIGHT Supabase PostgreSQL Schema & Row Level Security (RLS)
-- IMPORTANT: Run this script manually inside your Supabase project's SQL Editor.
-- Note: Raw camera image binaries are intentionally NOT stored by default.

create extension if not exists "pgcrypto";

-- 1. User Profiles (linked directly to Supabase auth.users)
create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  full_name text not null default '',
  preferred_name text not null default '',
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi')),
  speech_speed numeric(3,1) not null default 1.0 check (speech_speed between 0.6 and 2.0),
  description_preference text not null default 'detailed' check (description_preference in ('concise', 'detailed')),
  reading_priority text not null default 'safety' check (reading_priority in ('safety', 'text', 'objects')),
  describe_colors boolean not null default true,
  allergen_alerts text[] not null default '{}',
  shopping_preferences text not null default '',
  favourite_categories text[] not null default '{}',
  favourite_brands text[] not null default '{}',
  budget_range text not null default '',
  onboarding_completed boolean not null default false,
  assistance_profile text not null default 'balanced' check (assistance_profile in ('screen-reader', 'low-vision', 'balanced')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotent upgrades for existing user_profiles installations
alter table public.user_profiles add column if not exists email text not null default '';
alter table public.user_profiles add column if not exists full_name text not null default '';
alter table public.user_profiles add column if not exists preferred_name text not null default '';
alter table public.user_profiles add column if not exists preferred_language text not null default 'en';
alter table public.user_profiles add column if not exists speech_speed numeric(3,1) not null default 1.0;
alter table public.user_profiles add column if not exists description_preference text not null default 'detailed';
alter table public.user_profiles add column if not exists reading_priority text not null default 'safety';
alter table public.user_profiles add column if not exists describe_colors boolean not null default true;
alter table public.user_profiles add column if not exists allergen_alerts text[] not null default '{}';
alter table public.user_profiles add column if not exists shopping_preferences text not null default '';
alter table public.user_profiles add column if not exists favourite_categories text[] not null default '{}';
alter table public.user_profiles add column if not exists favourite_brands text[] not null default '{}';
alter table public.user_profiles add column if not exists budget_range text not null default '';
alter table public.user_profiles add column if not exists onboarding_completed boolean not null default false;
alter table public.user_profiles add column if not exists assistance_profile text not null default 'balanced';

-- 2. Personalised Preferences & Audio / Accessibility Settings
create table if not exists public.preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  preferred_language text not null default 'en' check (preferred_language in ('en', 'hi')),
  speech_speed numeric(3,1) not null default 1.0 check (speech_speed between 0.6 and 2.0),
  speech_pitch numeric(3,1) not null default 1.0 check (speech_pitch between 0.7 and 1.4),
  preferred_voice_uri text not null default '',
  auto_speak boolean not null default true,
  verbosity text not null default 'detailed' check (verbosity in ('concise', 'detailed')),
  reading_priority text not null default 'safety' check (reading_priority in ('safety', 'text', 'objects')),
  describe_colors boolean not null default true,
  allergen_alerts text[] not null default '{}',
  favorite_categories text[] not null default '{}',
  favorite_brands text[] not null default '{}',
  budget_range text not null default '',
  shopping_notes text not null default '',
  text_scale integer not null default 100 check (text_scale in (100, 112, 125, 140)),
  high_contrast boolean not null default false,
  thick_focus_ring boolean not null default true,
  reduced_motion boolean not null default false,
  camera_facing text not null default 'environment' check (camera_facing in ('environment', 'user')),
  store_scan_history boolean not null default true,
  pip_animations boolean not null default true,
  night_mode boolean not null default false,
  detection_mode text not null default 'balanced' check (detection_mode in ('quick', 'balanced', 'detailed')),
  audio_behavior text not null default 'balanced' check (audio_behavior in ('minimal', 'balanced', 'descriptive')),
  commentary_muted boolean not null default false,
  voice_engine text not null default 'natural-ai' check (voice_engine in ('natural-ai', 'browser')),
  neural_voice text not null default 'Kore' check (neural_voice in ('Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir')),
  updated_at timestamptz not null default now()
);

alter table public.preferences add column if not exists preferred_language text not null default 'en';
alter table public.preferences add column if not exists pip_animations boolean not null default true;
alter table public.preferences add column if not exists night_mode boolean not null default false;
alter table public.preferences add column if not exists detection_mode text not null default 'balanced';
alter table public.preferences add column if not exists audio_behavior text not null default 'balanced';
alter table public.preferences add column if not exists commentary_muted boolean not null default false;
alter table public.preferences add column if not exists voice_engine text not null default 'natural-ai';
alter table public.preferences add column if not exists neural_voice text not null default 'Kore';
alter table public.preferences alter column voice_engine set default 'natural-ai';
alter table public.preferences alter column verbosity set default 'detailed';

-- 3. Shopping List Items
create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  quantity text not null default '1',
  category text not null default 'Groceries',
  notes text not null default '',
  checked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Saved Favourite Products (text metadata only, no camera image blobs)
create table if not exists public.saved_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  brand text not null default '',
  category text not null default 'Groceries',
  price_text text not null default '',
  barcode text not null default '',
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 5. Optional Text-Only Scan History (never stores raw camera images by default)
create table if not exists public.scan_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('everyday', 'reading', 'shopping', 'clothing', 'currency')),
  title text not null,
  spoken_summary text not null,
  detailed_description text not null default '',
  confidence_note text not null default '',
  warnings text[] not null default '{}',
  detected_items text[] not null default '{}',
  structured_fields jsonb not null default '[]'::jsonb,
  text_chunks text[] not null default '{}',
  custom_question text,
  barcode_value text,
  model text not null default 'gemini-helium',
  analyzed_at timestamptz not null default now()
);

-- Indexes for fast per-user queries
create index if not exists idx_shopping_items_user on public.shopping_items(user_id, created_at desc);
create index if not exists idx_saved_products_user on public.saved_products(user_id, created_at desc);
create index if not exists idx_scan_history_user on public.scan_history(user_id, analyzed_at desc);

-- Enable Row Level Security (RLS) on every table
alter table public.user_profiles enable row level security;
alter table public.preferences enable row level security;
alter table public.shopping_items enable row level security;
alter table public.saved_products enable row level security;
alter table public.scan_history enable row level security;

-- user_profiles policies (users can only read, insert, update, and delete their own row)
drop policy if exists "user_profiles_select_own" on public.user_profiles;
create policy "user_profiles_select_own" on public.user_profiles
  for select using (auth.uid() = user_id);

drop policy if exists "user_profiles_insert_own" on public.user_profiles;
create policy "user_profiles_insert_own" on public.user_profiles
  for insert with check (auth.uid() = user_id);

drop policy if exists "user_profiles_update_own" on public.user_profiles;
create policy "user_profiles_update_own" on public.user_profiles
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "user_profiles_delete_own" on public.user_profiles;
create policy "user_profiles_delete_own" on public.user_profiles
  for delete using (auth.uid() = user_id);

-- preferences policies
drop policy if exists "preferences_select_own" on public.preferences;
create policy "preferences_select_own" on public.preferences
  for select using (auth.uid() = user_id);

drop policy if exists "preferences_insert_own" on public.preferences;
create policy "preferences_insert_own" on public.preferences
  for insert with check (auth.uid() = user_id);

drop policy if exists "preferences_update_own" on public.preferences;
create policy "preferences_update_own" on public.preferences
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "preferences_delete_own" on public.preferences;
create policy "preferences_delete_own" on public.preferences
  for delete using (auth.uid() = user_id);

-- shopping_items policies
drop policy if exists "shopping_items_all_own" on public.shopping_items;
create policy "shopping_items_all_own" on public.shopping_items
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- saved_products policies
drop policy if exists "saved_products_all_own" on public.saved_products;
create policy "saved_products_all_own" on public.saved_products
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- scan_history policies
drop policy if exists "scan_history_all_own" on public.scan_history;
create policy "scan_history_all_own" on public.scan_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Automatically update updated_at timestamps
create or replace function public.set_voxsight_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_user_profiles_updated_at on public.user_profiles;
create trigger trg_user_profiles_updated_at
  before update on public.user_profiles
  for each row execute function public.set_voxsight_updated_at();

drop trigger if exists trg_preferences_updated_at on public.preferences;
create trigger trg_preferences_updated_at
  before update on public.preferences
  for each row execute function public.set_voxsight_updated_at();

drop trigger if exists trg_shopping_items_updated_at on public.shopping_items;
create trigger trg_shopping_items_updated_at
  before update on public.shopping_items
  for each row execute function public.set_voxsight_updated_at();

-- Auto-create clean user_profiles & preferences row when a new Auth user signs up
create or replace function public.handle_new_voxsight_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.user_profiles (user_id, email, full_name, preferred_name, onboarding_completed)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.raw_user_meta_data ->> 'preferred_name', new.raw_user_meta_data ->> 'full_name', ''),
    false
  )
  on conflict (user_id) do nothing;

  insert into public.preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_voxsight on auth.users;
create trigger on_auth_user_created_voxsight
  after insert on auth.users
  for each row execute function public.handle_new_voxsight_user();
