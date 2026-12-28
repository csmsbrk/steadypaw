-- Tables and who may read them. Nobody writes to a table directly: every change goes through a function in the next file.
-- Money is whole sen, never decimals. One ringgit is 100 sen.

create type public.member_role as enum ('supporter', 'rescuer', 'operator');
create type public.claim_status as enum ('submitted', 'held', 'rejected', 'part_paid', 'paid');
create type public.gift_cadence as enum ('once', 'monthly', 'quarterly');
create type public.ledger_kind as enum ('gift', 'fee', 'payout', 'correction');

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.funds (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_demo boolean not null default false,
  rescuer_cap numeric not null default 0.10 check (rescuer_cap > 0 and rescuer_cap <= 1),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.members (
  fund_id uuid not null references public.funds (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'supporter',
  primary key (fund_id, user_id)
);
create index on public.members (user_id);

create table public.rescuers (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null check (length(display_name) between 1 and 80),
  verified boolean not null default false,
  unique (fund_id, user_id)
);

create table public.animals (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  rescuer_id uuid not null references public.rescuers (id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  picture text,
  -- The facts the long-wait model uses, under the names it was trained with.
  facts jsonb not null,
  listed_on date not null default current_date check (listed_on <= current_date + 1),
  in_care_confirmed_at timestamptz not null default now(),
  adopted boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.animals (fund_id);
create index on public.animals (rescuer_id);

-- Kept apart from animals so that only operators can see it. A rescuer who could see it could probe it.
create table public.animal_risk (
  animal_id uuid primary key references public.animals (id) on delete cascade,
  fund_id uuid not null references public.funds (id) on delete cascade,
  risk double precision not null check (risk between 0 and 1),
  model_version text not null,
  scored_at timestamptz not null default now()
);

create table private.models (
  version text primary key,
  model jsonb not null,
  active boolean not null default false
);
create unique index one_active_model on private.models (active) where active;

create table public.claims (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  animal_id uuid not null references public.animals (id) on delete cascade,
  rescuer_id uuid not null references public.rescuers (id) on delete cascade,
  purpose text not null check (length(purpose) between 3 and 120),
  pay_to text not null check (pay_to in ('vet', 'rescuer')),
  amount_sen integer not null check (amount_sen between 100 and 500000),
  paid_sen integer not null default 0 check (paid_sen >= 0),
  status public.claim_status not null default 'submitted',
  reason text,
  created_at timestamptz not null default now(),
  check (paid_sen <= amount_sen)
);
create index on public.claims (fund_id, status);
create index on public.claims (animal_id);
create index on public.claims (rescuer_id);

create table public.receipts (
  claim_id uuid primary key references public.claims (id) on delete cascade,
  fund_id uuid not null references public.funds (id) on delete cascade,
  -- A small JPEG redrawn in the browser, which removes location and camera details.
  image text not null check (image like 'data:image/jpeg;base64,%' and length(image) <= 270000),
  exact_hash text not null,
  -- Made by the browser, so it helps an honest check but can't prove anything.
  look_hash bit(64) not null
);
create index on public.receipts (fund_id);

create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  claim_id uuid not null references public.claims (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  place integer not null,
  proposed_sen integer not null check (proposed_sen >= 0),
  over_cap boolean not null default false,
  decision text check (decision in ('approved', 'held', 'rejected')),
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  unique (claim_id, month)
);
create index on public.allocations (fund_id, month);

create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  animal_id uuid references public.animals (id) on delete set null,
  cadence public.gift_cadence not null,
  charge_sen integer not null check (charge_sen between 500 and 1000000),
  next_charge_on date,
  event_key text not null,
  simulated boolean not null default true,
  created_at timestamptz not null default now(),
  unique (fund_id, event_key)
);
create index on public.gifts (user_id);

create table public.ledger (
  id bigint generated always as identity primary key,
  fund_id uuid not null references public.funds (id) on delete cascade,
  kind public.ledger_kind not null,
  amount_sen integer not null,
  note text not null check (length(note) between 1 and 160),
  animal_id uuid references public.animals (id) on delete set null,
  claim_id uuid references public.claims (id) on delete set null,
  simulated boolean not null default true,
  event_key text not null,
  happened_at timestamptz not null default now(),
  unique (fund_id, event_key),
  check ((kind = 'gift' and amount_sen > 0) or (kind in ('fee', 'payout') and amount_sen < 0) or kind = 'correction')
);
create index on public.ledger (fund_id, happened_at desc);

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.funds (id) on delete cascade,
  animal_id uuid not null references public.animals (id) on delete cascade,
  version smallint not null check (version in (1, 2)),
  body text not null check (length(body) between 15 and 200),
  confirmed_true_at timestamptz not null,
  live boolean not null default true
);
create index on public.appeals (animal_id) where live;
create unique index one_live_version on public.appeals (animal_id, version) where live;

-- One row per person per appeal. Seeing it twice counts once.
create table public.appeal_views (
  appeal_id uuid not null references public.appeals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  opened_give boolean not null default false,
  first_seen_at timestamptz not null default now(),
  primary key (appeal_id, user_id)
);

-- Entries are added, never edited. The only delete allowed is removing a whole demo fund.
create function private.ledger_is_append_only() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' and not exists (select 1 from public.funds f where f.id = old.fund_id) then
    return old;
  end if;
  -- Removing an animal or claim blanks its link and nothing else.
  if tg_op = 'UPDATE' and to_jsonb(new) - 'animal_id' - 'claim_id' = to_jsonb(old) - 'animal_id' - 'claim_id'
     and (new.animal_id is null or new.animal_id = old.animal_id)
     and (new.claim_id is null or new.claim_id = old.claim_id) then
    return new;
  end if;
  raise exception 'Ledger entries can''t be changed. Add a correction instead.';
end $$;
create trigger append_only before update or delete on public.ledger
  for each row execute function private.ledger_is_append_only();

-- Who is asking? These run with the owner's rights so that the rules below don't loop through the members table.
create function private.role_in(fund uuid) returns public.member_role
language sql stable security definer set search_path = '' as $$
  select m.role from public.members m where m.fund_id = fund and m.user_id = (select auth.uid())
$$;
create function private.my_rescuer(fund uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.id from public.rescuers r
  where r.fund_id = fund and r.user_id = (select auth.uid()) and private.role_in(fund) = 'rescuer'
$$;

alter table public.funds enable row level security;
alter table public.members enable row level security;
alter table public.rescuers enable row level security;
alter table public.animals enable row level security;
alter table public.animal_risk enable row level security;
alter table public.claims enable row level security;
alter table public.receipts enable row level security;
alter table public.allocations enable row level security;
alter table public.gifts enable row level security;
alter table public.ledger enable row level security;
alter table public.appeals enable row level security;
alter table public.appeal_views enable row level security;
alter table private.models enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select on public.funds, public.members, public.rescuers, public.animals, public.animal_risk, public.claims,
  public.receipts, public.allocations, public.gifts, public.ledger, public.appeals to authenticated;

create policy "members see their fund" on public.funds for select to authenticated
  using (private.role_in(id) is not null);
create policy "people see their own membership" on public.members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "operators, and rescuers themselves" on public.rescuers for select to authenticated
  using (private.role_in(fund_id) = 'operator' or id = private.my_rescuer(fund_id));
create policy "members see animals" on public.animals for select to authenticated
  using (private.role_in(fund_id) is not null);
create policy "operators see risk" on public.animal_risk for select to authenticated
  using (private.role_in(fund_id) = 'operator');
create policy "operators, and the rescuer who claimed" on public.claims for select to authenticated
  using (private.role_in(fund_id) = 'operator' or rescuer_id = private.my_rescuer(fund_id));
create policy "operators, and the rescuer who claimed" on public.receipts for select to authenticated
  using (private.role_in(fund_id) = 'operator'
    or exists (select 1 from public.claims c where c.id = claim_id and c.rescuer_id = private.my_rescuer(c.fund_id)));
create policy "operators see allocations" on public.allocations for select to authenticated
  using (private.role_in(fund_id) = 'operator');
create policy "people see their own gifts" on public.gifts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "members see the ledger" on public.ledger for select to authenticated
  using (private.role_in(fund_id) is not null);
create policy "members see live appeals" on public.appeals for select to authenticated
  using (live and private.role_in(fund_id) is not null);
