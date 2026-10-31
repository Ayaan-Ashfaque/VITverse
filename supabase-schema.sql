-- VITverse starter schema. Run once in Supabase SQL Editor after creating a project.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 24),
  created_at timestamptz not null default now()
);

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,32}$'),
  name text not null check (char_length(name) between 2 and 48),
  description text not null default '',
  accent text not null default 'mint',
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 180),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  is_removed boolean not null default false
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now(),
  is_removed boolean not null default false
);

create table if not exists public.votes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  reason text not null check (reason in ('spam', 'harassment', 'private_information', 'other')),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'closed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, post_id)
);

-- Aggregate votes without exposing who voted. Users can read only their own vote row.
create or replace function public.get_post_stats(target_post_ids uuid[])
returns table (post_id uuid, score integer, upvotes integer, downvotes integer, comment_count integer, my_vote smallint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_vit_email() then
    raise exception 'Verified VIT Bhopal sign-in required.';
  end if;
  return query
    select p.id,
      coalesce((select sum(v.value)::integer from public.votes v where v.post_id = p.id), 0),
      coalesce((select count(*)::integer from public.votes v where v.post_id = p.id and v.value = 1), 0),
      coalesce((select count(*)::integer from public.votes v where v.post_id = p.id and v.value = -1), 0),
      coalesce((select count(*)::integer from public.comments c where c.post_id = p.id and c.is_removed = false), 0),
      (select v.value from public.votes v where v.post_id = p.id and v.user_id = auth.uid())
    from public.posts p
    where p.id = any(target_post_ids) and p.is_removed = false;
end;
$$;

create index if not exists posts_feed_idx on public.posts (created_at desc) where is_removed = false;
create index if not exists posts_community_feed_idx on public.posts (community_id, created_at desc) where is_removed = false;
create index if not exists comments_post_idx on public.comments (post_id, created_at) where is_removed = false;
create index if not exists votes_post_idx on public.votes (post_id);

create or replace function public.is_vit_email()
returns boolean language sql stable as $$
  select coalesce((auth.jwt() ->> 'email') ~* '@vitbhopal\.ac\.in$', false)
$$;

create or replace function public.create_profile_for_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if lower(coalesce(new.email, '')) !~ '@vitbhopal\.ac\.in$' then
    raise exception 'Use a verified VIT Bhopal email address.';
  end if;
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), 'Campus student'), 24));
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_vitverse on auth.users;
create trigger on_auth_user_created_vitverse after insert on auth.users
for each row execute procedure public.create_profile_for_new_user();

insert into public.communities (slug, name, description, accent) values
  ('campus-life', 'Campus life', 'The everyday bits, big and small.', 'mint'),
  ('academics', 'Academics', 'Questions, resources, and study talk.', 'blue'),
  ('clubs-events', 'Clubs & events', 'Find a club, share an event, meet people.', 'lilac'),
  ('hostel-life', 'Hostel life', 'The joys and chaos of living on campus.', 'peach'),
  ('placements', 'Placements', 'Experiences, preparation, and opportunities.', 'yellow'),
  ('tech-and-projects', 'Tech & projects', 'Build things and learn together.', 'mint'),
  ('ask-campus', 'Ask campus', 'Questions for people who know the place.', 'blue')
on conflict (slug) do nothing;

alter table public.profiles enable row level security;
alter table public.communities enable row level security;
alter table public.posts enable row level security;
alter table public.comments enable row level security;
alter table public.votes enable row level security;
alter table public.reports enable row level security;

create policy "verified students can read profiles" on public.profiles for select to authenticated
  using (public.is_vit_email());
create policy "students can add their own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()) and public.is_vit_email());
create policy "students can edit their display name" on public.profiles for update to authenticated
  using (id = (select auth.uid()) and public.is_vit_email())
  with check (id = (select auth.uid()) and public.is_vit_email());

create policy "verified students can read communities" on public.communities for select to authenticated
  using (public.is_vit_email());

create policy "verified students can read visible posts" on public.posts for select to authenticated
  using (public.is_vit_email() and is_removed = false);
create policy "students can create posts as themselves" on public.posts for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_vit_email() and is_removed = false);
create policy "authors can edit their posts" on public.posts for update to authenticated
  using (author_id = (select auth.uid()) and public.is_vit_email())
  with check (author_id = (select auth.uid()) and public.is_vit_email());
create policy "authors can remove their posts" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_vit_email());

create policy "verified students can read visible comments" on public.comments for select to authenticated
  using (public.is_vit_email() and is_removed = false);
create policy "students can comment as themselves" on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and public.is_vit_email() and is_removed = false);
create policy "authors can edit their comments" on public.comments for update to authenticated
  using (author_id = (select auth.uid()) and public.is_vit_email())
  with check (author_id = (select auth.uid()) and public.is_vit_email());
create policy "authors can remove their comments" on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) and public.is_vit_email());

create policy "students can read only their own vote" on public.votes for select to authenticated
  using (user_id = (select auth.uid()) and public.is_vit_email());
create policy "students can vote as themselves" on public.votes for insert to authenticated
  with check (user_id = (select auth.uid()) and public.is_vit_email());
create policy "students can change their vote" on public.votes for update to authenticated
  using (user_id = (select auth.uid()) and public.is_vit_email())
  with check (user_id = (select auth.uid()) and public.is_vit_email());
create policy "students can remove their vote" on public.votes for delete to authenticated
  using (user_id = (select auth.uid()) and public.is_vit_email());

create policy "students can report posts" on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and public.is_vit_email());
create policy "students can read their own reports" on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()) and public.is_vit_email());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.communities to authenticated;
grant select, insert, update, delete on public.posts to authenticated;
grant select, insert, update, delete on public.comments to authenticated;
grant select, insert, update, delete on public.votes to authenticated;
grant select, insert on public.reports to authenticated;
grant execute on function public.get_post_stats(uuid[]) to authenticated;

