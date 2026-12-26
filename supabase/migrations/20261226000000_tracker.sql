-- Everything lives in a private schema. Supabase's public Data API doesn't expose it,
-- so the only way in is this app's server, and row level security still applies there.
create schema tracker;
grant usage on schema tracker to authenticated;

create table tracker.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  time_zone text not null default 'UTC' check (length(time_zone) <= 64),
  email_reminders boolean not null default true,
  last_emailed_on date,
  last_emailed_at timestamptz,
  unsubscribe_token uuid not null unique default gen_random_uuid()
);

create table tracker.applications (
  id integer generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  company text not null check (length(company) between 1 and 500),
  role text not null check (length(role) between 1 and 500),
  url text not null default '' check (length(url) <= 600),
  location text not null default '' check (length(location) <= 500),
  salary text not null default '' check (length(salary) <= 500),
  contact text not null default '' check (length(contact) <= 500),
  notes text not null default '' check (length(notes) <= 50000),
  job_description text not null default '' check (length(job_description) <= 50000),
  applied_on date,
  status text not null check (status in ('saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  unique (id, user_id)
);
create index applications_user on tracker.applications (user_id);

-- The two-column foreign keys stop a row being attached to someone else's application.
create table tracker.events (
  id integer generated always as identity primary key,
  application_id integer not null,
  user_id uuid not null default auth.uid(),
  status text not null check (status in ('saved', 'applied', 'interview', 'offer', 'rejected', 'withdrawn')),
  date date not null,
  foreign key (application_id, user_id) references tracker.applications (id, user_id) on delete cascade
);
create index events_application on tracker.events (application_id, user_id);
create index events_user on tracker.events (user_id);

create table tracker.reminders (
  id integer generated always as identity primary key,
  application_id integer not null,
  user_id uuid not null default auth.uid(),
  due_on date not null,
  note text not null check (length(note) between 1 and 200),
  done boolean not null default false,
  emailed_at timestamptz,
  foreign key (application_id, user_id) references tracker.applications (id, user_id) on delete cascade
);
create index reminders_application on tracker.reminders (application_id, user_id);
create index reminders_user on tracker.reminders (user_id);
create index reminders_to_email on tracker.reminders (due_on) where not done and emailed_at is null;

create table tracker.cvs (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (length(name) <= 200),
  text text not null check (length(text) <= 200000),
  updated_on date not null
);

alter table tracker.profiles enable row level security;
alter table tracker.applications enable row level security;
alter table tracker.events enable row level security;
alter table tracker.reminders enable row level security;
alter table tracker.cvs enable row level security;

create policy own_rows on tracker.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on tracker.applications for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on tracker.events for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on tracker.reminders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on tracker.cvs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on all tables in schema tracker to authenticated;
