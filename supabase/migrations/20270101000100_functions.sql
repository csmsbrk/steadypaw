-- Every change to the data happens here, after a check on who is asking.

create function private.require_role(fund uuid, needed public.member_role) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.role_in(fund) is distinct from needed then
    raise exception 'Only a % can do this.', needed using errcode = '42501';
  end if;
end $$;

-- Long-wait risk ---------------------------------------------------------------------------------------------

-- Walks the exported trees. Must match score_export() in ml/steadypaw/train_longwait.py.
create function private.wait_risk(facts jsonb, m jsonb) returns double precision
language plpgsql immutable set search_path = '' as $$
declare
  row_values numeric[] := '{}';
  feature text;
  level bigint;
  node jsonb;
  total double precision := 0;
  goes_left boolean;
begin
  for feature in select jsonb_array_elements_text(m -> 'features') loop
    if m -> 'category_levels' ? feature then
      select t.place - 1 into level
      from jsonb_array_elements(m -> 'category_levels' -> feature) with ordinality t (value, place)
      where t.value = facts -> feature;
      row_values := row_values || coalesce(level, -1)::numeric;
    else
      row_values := row_values || (facts ->> feature)::numeric;
    end if;
  end loop;
  for node in select value from jsonb_array_elements(m -> 'trees') loop
    while jsonb_typeof(node) = 'array' loop
      if jsonb_typeof(node -> 1) = 'array' then
        goes_left := (node -> 1) @> to_jsonb(row_values[(node ->> 0)::int + 1]);
      else
        goes_left := row_values[(node ->> 0)::int + 1] <= (node ->> 1)::numeric;
      end if;
      node := case when goes_left then node -> 3 else node -> 4 end;
    end loop;
    total := total + (node #>> '{}')::double precision;
  end loop;
  return 1 / (1 + exp(-total));
end $$;

create function private.score_animal() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.animal_risk (animal_id, fund_id, risk, model_version)
  select new.id, new.fund_id, private.wait_risk(new.facts, m.model), m.version from private.models m where m.active
  on conflict (animal_id) do update
    set risk = excluded.risk, model_version = excluded.model_version, scored_at = now();
  return new;
end $$;
create trigger score_animal after insert or update of facts on public.animals
  for each row execute function private.score_animal();

create function private.check_facts(f jsonb) returns void language plpgsql immutable set search_path = '' as $$
declare
  k text;
  whole constant text := '^[0-9]{1,5}$';
begin
  foreach k in array array['Type','Breed1','Breed2','Gender','Color1','Color2','Color3','MaturitySize','FurLength',
    'Vaccinated','Dewormed','Sterilized','Health','State','Age','Quantity'] loop
    if coalesce(jsonb_typeof(f -> k), '') <> 'number' or (f ->> k) !~ whole then
      raise exception 'Please fill in every fact about the animal (%).', k;
    end if;
  end loop;
  if (f ->> 'Type')::int not in (1, 2) or (f ->> 'Age')::int > 300 or (f ->> 'Quantity')::int not between 1 and 30 then
    raise exception 'One of the facts about the animal is out of range.';
  end if;
end $$;

-- Gifts ------------------------------------------------------------------------------------------------------

-- Billplz's published Basic prices, checked 28 December 2026: online banking RM1.25; card auto-deduct 2.3% + RM1.25.
create function public.gift_fee_sen(charge_sen integer, cadence public.gift_cadence) returns integer
language sql immutable set search_path = '' as $$
  select (125 + case when cadence = 'once' then 0 else ceil(charge_sen * 0.023) end)::integer
$$;

-- amount_sen is the amount per month, or the whole gift when it's one-off.
create function public.give(fund uuid, amount_sen integer, cadence public.gift_cadence, event_key text, animal uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  charge integer := case when give.cadence = 'quarterly' then give.amount_sen * 3 else give.amount_sen end;
  gift uuid;
begin
  if private.role_in(fund) is null then
    raise exception 'Join the fund first.' using errcode = '42501';
  end if;
  if give.amount_sen is null or give.amount_sen not between 500 and 300000 then
    raise exception 'Please choose an amount from RM5 to RM3,000.';
  end if;
  if length(coalesce(give.event_key, '')) not between 8 and 80 then
    raise exception 'Missing payment reference.';
  end if;
  if animal is not null and not exists (select 1 from public.animals a where a.id = animal and a.fund_id = fund) then
    raise exception 'That animal isn''t part of this fund.';
  end if;
  -- One at a time per fund, so a double tap can't slip between the check and the insert.
  perform 1 from public.funds f where f.id = fund for update;
  select g.id into gift from public.gifts g
  where g.fund_id = fund and g.event_key = give.event_key and g.user_id = (select auth.uid());
  if found then
    return gift;
  end if;
  if (select count(*) from public.gifts g
      where g.user_id = (select auth.uid()) and g.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'That''s a lot of gifts in an hour. Please try again later.';
  end if;
  insert into public.gifts (fund_id, user_id, animal_id, cadence, charge_sen, next_charge_on, event_key)
  values (fund, (select auth.uid()), animal, give.cadence, charge,
    case give.cadence when 'monthly' then current_date + interval '1 month'
                      when 'quarterly' then current_date + interval '3 months' end, give.event_key)
  returning id into gift;
  insert into public.ledger (fund_id, kind, amount_sen, note, event_key) values
    (fund, 'gift', charge, case give.cadence when 'once' then 'One-off gift' when 'monthly' then 'Monthly gift'
                           else 'Quarterly gift' end, 'gift:' || gift),
    (fund, 'fee', -public.gift_fee_sen(charge, give.cadence), 'Payment fee', 'fee:' || gift);
  return gift;
end $$;

create function public.stop_gift(gift uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.gifts g set next_charge_on = null where g.id = gift and g.user_id = (select auth.uid());
  if not found then raise exception 'Gift not found.' using errcode = '42501'; end if;
end $$;

-- Animals, claims and appeals ----------------------------------------------------------------------------------

create function public.save_animal(fund uuid, name text, facts jsonb, listed_on date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid;
  animal uuid;
begin
  perform private.require_role(fund, 'rescuer');
  me := private.my_rescuer(fund);
  perform private.check_facts(facts);
  if (select count(*) from public.animals a where a.rescuer_id = me and a.created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve added 20 animals today. Please carry on tomorrow.';
  end if;
  insert into public.animals (fund_id, rescuer_id, name, facts, listed_on)
  values (fund, me, trim(save_animal.name), save_animal.facts, save_animal.listed_on) returning id into animal;
  return animal;
end $$;

create function private.my_animal(animal uuid) returns public.animals
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.animals;
begin
  select * into a from public.animals x where x.id = animal and x.rescuer_id = private.my_rescuer(x.fund_id);
  if a.id is null then
    raise exception 'Only the rescuer caring for this animal can do this.' using errcode = '42501';
  end if;
  return a;
end $$;

create function public.confirm_in_care(animal uuid, adopted boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.animals := private.my_animal(animal);
begin
  update public.animals x set in_care_confirmed_at = now(), adopted = confirm_in_care.adopted where x.id = a.id;
end $$;

create function public.submit_claim(animal uuid, purpose text, pay_to text, amount_sen integer, receipt text, look_hash text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  a public.animals := private.my_animal(animal);
  claim uuid;
begin
  if receipt is null or submit_claim.look_hash is null or submit_claim.look_hash !~ '^[01]{64}$' then
    raise exception 'Please add a photo of the bill or receipt.';
  end if;
  if (select count(*) from public.claims c where c.rescuer_id = a.rescuer_id and c.created_at > now() - interval '1 day') >= 10 then
    raise exception 'You''ve sent 10 claims today. Please carry on tomorrow.';
  end if;
  insert into public.claims (fund_id, animal_id, rescuer_id, purpose, pay_to, amount_sen)
  values (a.fund_id, a.id, a.rescuer_id, trim(submit_claim.purpose), submit_claim.pay_to, submit_claim.amount_sen)
  returning id into claim;
  insert into public.receipts (claim_id, fund_id, image, exact_hash, look_hash)
  values (claim, a.fund_id, receipt, md5(receipt), submit_claim.look_hash::bit(64));
  return claim;
end $$;

create function public.publish_appeal(animal uuid, versions text[], everything_is_true boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  a public.animals := private.my_animal(animal);
begin
  if everything_is_true is not true then
    raise exception 'Please confirm that everything in the appeal is true.';
  end if;
  if coalesce(cardinality(versions), 0) not between 1 and 2 then
    raise exception 'Publish one version, or two to test them against each other.';
  end if;
  if cardinality(versions) = 2 and lower(trim(versions[1])) = lower(trim(versions[2])) then
    raise exception 'The two versions are the same.';
  end if;
  update public.appeals p set live = false where p.animal_id = a.id and p.live;
  insert into public.appeals (fund_id, animal_id, version, body, confirmed_true_at)
  select a.fund_id, a.id, v.place, trim(v.body), now() from unnest(versions) with ordinality v (body, place);
end $$;

-- Gives each person one version, always the same one, split evenly.
create function public.see_appeal(animal uuid) returns table (id uuid, body text)
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  chosen public.appeals;
begin
  select p.* into chosen from public.appeals p
  where p.animal_id = animal and p.live and private.role_in(p.fund_id) is not null
  order by md5(p.id::text || me::text) limit 1;
  if chosen.id is null then return; end if;
  -- Rescuers and operators looking at the page aren't supporters, so they don't count.
  if private.role_in(chosen.fund_id) = 'supporter' then
    insert into public.appeal_views (appeal_id, user_id) values (chosen.id, me) on conflict do nothing;
  end if;
  return query select chosen.id, chosen.body;
end $$;

create function public.opened_give(appeal uuid) returns void language sql security definer set search_path = '' as $$
  update public.appeal_views v set opened_give = true where v.appeal_id = appeal and v.user_id = (select auth.uid())
$$;

create function public.appeal_results(animal uuid) returns table (version smallint, body text, views bigint, opened bigint)
language plpgsql stable security definer set search_path = '' as $$
declare
  a public.animals := private.my_animal(animal);
begin
  return query select p.version, p.body, count(v.user_id), count(v.user_id) filter (where v.opened_give)
    from public.appeals p left join public.appeal_views v on v.appeal_id = p.id
    where p.animal_id = a.id and p.live group by p.id order by p.version;
end $$;

-- What supporters may know about costs: totals only, never the claims themselves.
create function public.animal_costs(fund uuid) returns table (animal_id uuid, needed_sen bigint, covered_sen bigint)
language sql stable security definer set search_path = '' as $$
  select c.animal_id, sum(c.amount_sen), sum(c.paid_sen) from public.claims c
  where c.fund_id = fund and c.status <> 'rejected' and private.role_in(fund) is not null group by c.animal_id
$$;

create function public.fund_totals(fund uuid)
returns table (gifts_sen bigint, fees_sen bigint, payouts_sen bigint, balance_sen bigint, animals_helped bigint)
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(l.amount_sen) filter (where l.kind = 'gift'), 0), coalesce(-sum(l.amount_sen) filter (where l.kind = 'fee'), 0),
    coalesce(-sum(l.amount_sen) filter (where l.kind = 'payout'), 0), coalesce(sum(l.amount_sen), 0),
    count(distinct l.animal_id) filter (where l.kind = 'payout')
  from public.ledger l where l.fund_id = fund and private.role_in(fund) is not null
$$;

-- Monthly allocation -------------------------------------------------------------------------------------------

-- Shares out the balance. First pass: highest long-wait risk first, up to the cap for each rescuer.
-- Second pass: whatever would go unspent, in the same order, without the cap.
-- The same data always gives the same answer. Undecided proposals are replaced; decisions are kept.
create function private.allocate(fund uuid, month date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  money bigint;
  cap bigint;
  used jsonb;
  c record;
  part bigint;
  place integer := 0;
begin
  perform 1 from public.funds f where f.id = fund for update;
  delete from public.allocations x where x.fund_id = fund and x.month = allocate.month and x.decision is null;
  select coalesce(sum(l.amount_sen), 0) into money from public.ledger l where l.fund_id = fund;
  -- The month's fund is what's left plus what this month's approvals have already paid.
  select floor((money + coalesce(sum(x.proposed_sen), 0)) * (select f.rescuer_cap from public.funds f where f.id = fund))
    into cap from public.allocations x where x.fund_id = fund and x.month = allocate.month and x.decision = 'approved';
  select coalesce(jsonb_object_agg(t.rescuer_id, t.paid), '{}') into used from (
    select k.rescuer_id, sum(x.proposed_sen) paid from public.allocations x join public.claims k on k.id = x.claim_id
    where x.fund_id = fund and x.month = allocate.month and x.decision = 'approved' group by k.rescuer_id) t;

  create temp table if not exists pg_temp.plan (claim_id uuid primary key, rescuer_id uuid, place int, wants bigint, gets bigint, over boolean);
  truncate pg_temp.plan;
  insert into pg_temp.plan
  select k.id, k.rescuer_id, row_number() over (order by r.risk desc, k.created_at, k.id), k.amount_sen - k.paid_sen, 0, false
  from public.claims k
  join public.animals a on a.id = k.animal_id
  join public.animal_risk r on r.animal_id = a.id
  join public.rescuers s on s.id = k.rescuer_id
  join public.receipts e on e.claim_id = k.id
  where k.fund_id = fund and k.status in ('submitted', 'part_paid') and s.verified and not a.adopted
    and a.in_care_confirmed_at > now() - interval '14 days'
    and not exists (select 1 from public.allocations x where x.claim_id = k.id and x.month = allocate.month);

  for c in select * from pg_temp.plan p order by p.place loop
    exit when money <= 0;
    part := greatest(0, least(c.wants, money, cap - coalesce((used ->> c.rescuer_id::text)::bigint, 0)));
    update pg_temp.plan p set gets = part where p.claim_id = c.claim_id;
    used := used || jsonb_build_object(c.rescuer_id, coalesce((used ->> c.rescuer_id::text)::bigint, 0) + part);
    money := money - part;
  end loop;
  for c in select * from pg_temp.plan p where p.gets < p.wants order by p.place loop
    exit when money <= 0;
    part := least(c.wants - c.gets, money);
    update pg_temp.plan p set gets = p.gets + part, over = true where p.claim_id = c.claim_id;
    money := money - part;
  end loop;
  insert into public.allocations (fund_id, claim_id, month, place, proposed_sen, over_cap)
  select fund, p.claim_id, allocate.month, p.place, p.gets, p.over from pg_temp.plan p;
  get diagnostics place = row_count;
  return place;
end $$;

create function public.run_allocation(fund uuid) returns integer language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_role(fund, 'operator');
  return private.allocate(fund, date_trunc('month', now())::date);
end $$;

create function public.decide(allocation uuid, decision text, reason text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  x public.allocations;
  k public.claims;
begin
  select * into x from public.allocations t where t.id = allocation;
  if x.id is null then raise exception 'That claim is no longer in the queue.' using errcode = '42501'; end if;
  perform private.require_role(x.fund_id, 'operator');
  perform 1 from public.funds f where f.id = x.fund_id for update;
  -- Read again now that we hold the lock: someone else may have decided first.
  select * into x from public.allocations t where t.id = allocation for update;
  if x.id is null or x.decision is not null then raise exception 'This claim has already been decided.'; end if;
  if decide.decision is null or decide.decision not in ('approved', 'held', 'rejected') then
    raise exception 'Choose approve, hold or reject.';
  end if;
  if decide.decision <> 'approved' and length(trim(coalesce(reason, ''))) < 3 then
    raise exception 'Please give a reason, so the rescuer knows what to do.';
  end if;
  select * into k from public.claims c where c.id = x.claim_id for update;
  -- An operator who is also the rescuer can't pay themselves.
  if exists (select 1 from public.rescuers r where r.id = k.rescuer_id and r.user_id = (select auth.uid()))
     and not (select f.is_demo from public.funds f where f.id = x.fund_id) then
    raise exception 'You can''t decide your own claim. Ask another operator.' using errcode = '42501';
  end if;
  if decide.decision = 'approved' then
    if x.proposed_sen <= 0 then raise exception 'There''s no money left for this claim this month.'; end if;
    if (select sum(l.amount_sen) from public.ledger l where l.fund_id = x.fund_id) < x.proposed_sen then
      raise exception 'The fund doesn''t have enough money for this.';
    end if;
    insert into public.ledger (fund_id, kind, amount_sen, note, animal_id, claim_id, event_key)
    values (x.fund_id, 'payout', -x.proposed_sen,
      left('Paid to ' || case k.pay_to when 'vet' then 'vet' else 'rescuer' end || ': ' ||
        (select a.name from public.animals a where a.id = k.animal_id), 160), k.animal_id, k.id, 'payout:' || x.id);
    update public.claims c set paid_sen = c.paid_sen + x.proposed_sen, reason = nullif(trim(decide.reason), ''),
      status = case when c.paid_sen + x.proposed_sen >= c.amount_sen then 'paid' else 'part_paid' end::public.claim_status
    where c.id = k.id;
  else
    update public.claims c set status = decide.decision::public.claim_status, reason = trim(decide.reason) where c.id = k.id;
  end if;
  update public.allocations t set decision = decide.decision, decided_by = (select auth.uid()), decided_at = now()
  where t.id = x.id;
end $$;

-- The rescuer has fixed what the operator asked about, so the claim goes back into the queue.
create function public.resubmit_claim(claim uuid) returns void language plpgsql security definer set search_path = '' as $$
declare
  k public.claims;
begin
  select * into k from public.claims c where c.id = claim and c.rescuer_id = private.my_rescuer(c.fund_id) for update;
  if k.id is null then raise exception 'Claim not found.' using errcode = '42501'; end if;
  if k.status <> 'held' then raise exception 'Only a claim on hold can be sent again.'; end if;
  update public.claims c set status = case when c.paid_sen > 0 then 'part_paid' else 'submitted' end::public.claim_status where c.id = k.id;
  delete from public.allocations x where x.claim_id = k.id and x.decision = 'held';
end $$;

-- Receipts that look like one on another claim. A reason to look, not proof of fraud.
create function public.receipt_matches(fund uuid) returns table (claim_id uuid, other_claim_id uuid, exact boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_role(fund, 'operator');
  return query select a.claim_id, b.claim_id, a.exact_hash = b.exact_hash
    from public.receipts a join public.receipts b on b.fund_id = a.fund_id and b.claim_id <> a.claim_id
    where a.fund_id = fund and (a.exact_hash = b.exact_hash or bit_count(a.look_hash # b.look_hash) <= 5);
end $$;

create function public.set_verified(rescuer uuid, verified boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  fund uuid := (select r.fund_id from public.rescuers r where r.id = rescuer);
begin
  perform private.require_role(fund, 'operator');
  update public.rescuers r set verified = coalesce(set_verified.verified, false) where r.id = rescuer;
end $$;

-- Supabase lets everyone run new functions unless told otherwise.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.role_in, private.my_rescuer to authenticated;
grant execute on function public.gift_fee_sen, public.give, public.stop_gift, public.save_animal, public.confirm_in_care,
  public.submit_claim, public.publish_appeal, public.see_appeal, public.opened_give, public.appeal_results,
  public.animal_costs, public.fund_totals, public.run_allocation, public.decide, public.resubmit_claim,
  public.receipt_matches, public.set_verified to authenticated;
