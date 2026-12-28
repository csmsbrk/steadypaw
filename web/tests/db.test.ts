// Runs against the local Supabase (npx supabase start), signed in as real users through the public API.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import pg from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";

const root = new URL("../../", import.meta.url).pathname;
const env = Object.fromEntries(
  execFileSync("npx", ["supabase", "status", "-o", "env", "--workdir", root], { encoding: "utf8", stdio: "pipe" })
    .split("\n").filter((l) => l.includes("=")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replaceAll('"', "")]),
);
const admin = new pg.Pool({ connectionString: env.DB_URL });
const sql = async (text: string, values: unknown[] = []) => (await admin.query(text, values)).rows;
const users: string[] = [];

type Person = { db: SupabaseClient; id: string };
async function person(): Promise<Person> {
  const db = createClient(env.API_URL, env.PUBLISHABLE_KEY ?? env.ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await db.auth.signInAnonymously();
  if (error) throw error;
  users.push(data.user!.id);
  return { db, id: data.user!.id };
}
async function call(p: Person, name: string, args: object = {}) {
  const { data, error } = await p.db.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
const facts = { Type: 1, Breed1: 307, Breed2: 0, Gender: 1, Color1: 1, Color2: 0, Color3: 0, MaturitySize: 2, FurLength: 1,
  Vaccinated: 1, Dewormed: 1, Sterilized: 1, Health: 1, State: 41326, Age: 24, Quantity: 1 };
const look = "10".repeat(32);
const bill = (n: number) => `data:image/jpeg;base64,${"A".repeat(20)}${n}`;

// One real (not demo) fund with a separate person in each role, and an outsider.
let fund: string, supporter: Person, rescuer: Person, rival: Person, operator: Person, outsider: Person;
let animal: string, claim: string;

beforeAll(async () => {
  [supporter, rescuer, rival, operator, outsider] = await Promise.all([0, 1, 2, 3, 4].map(person));
  [{ id: fund }] = await sql("insert into funds (name) values ('Test fund') returning id");
  for (const [p, role] of [[supporter, "supporter"], [rescuer, "rescuer"], [rival, "rescuer"], [operator, "operator"]] as const)
    await sql("insert into members values ($1, $2, $3)", [fund, p.id, role]);
  for (const p of [rescuer, rival])
    await sql("insert into rescuers (fund_id, user_id, display_name, verified) values ($1, $2, 'R', true)", [fund, p.id]);
  animal = await call(rescuer, "save_animal", { fund, name: "Milo", facts, listed_on: "2026-01-01" });
  claim = await call(rescuer, "submit_claim", { animal, purpose: "Vaccine", pay_to: "vet", amount_sen: 10000, receipt: bill(1), look_hash: look });
});
afterAll(async () => {
  await sql("delete from funds where id = $1 or created_by = any($2)", [fund, users]);
  await sql("delete from auth.users where id = any($1)", [users]);
  await admin.end();
});

test("each role sees only what it should", async () => {
  const count = async (p: Person, table: string) => {
    const { data, error } = await p.db.from(table).select("*");
    if (error) throw error;
    return data.length;
  };
  const seen: Record<string, number[]> = {};
  for (const table of ["animals", "claims", "receipts", "animal_risk", "allocations", "rescuers"])
    seen[table] = await Promise.all([supporter, rescuer, rival, operator, outsider].map((p) => count(p, table)));
  expect(seen).toEqual({
    animals: [1, 1, 1, 1, 0], claims: [0, 1, 0, 1, 0], receipts: [0, 1, 0, 1, 0], animal_risk: [0, 0, 0, 1, 0],
    allocations: [0, 0, 0, 0, 0], rescuers: [0, 1, 1, 2, 0],
  });
});

test("nobody can write to a table directly, not even an operator", async () => {
  for (const p of [supporter, rescuer, operator]) {
    expect((await p.db.from("ledger").insert({ fund_id: fund, kind: "gift", amount_sen: 100, note: "x", event_key: "x" })).error).toBeTruthy();
    expect((await p.db.from("members").update({ role: "operator" }).eq("user_id", p.id)).error).toBeTruthy();
    expect((await p.db.from("claims").update({ status: "paid" }).eq("id", claim)).error).toBeTruthy();
    expect((await p.db.from("animal_risk").update({ risk: 1 }).eq("animal_id", animal)).error).toBeTruthy();
  }
});

test("someone who isn't signed in can't read or run anything", async () => {
  const db = createClient(env.API_URL, env.PUBLISHABLE_KEY ?? env.ANON_KEY, { auth: { persistSession: false } });
  expect((await db.from("animals").select("*")).error).toBeTruthy();
  expect((await db.rpc("start_demo")).error).toBeTruthy();
  expect((await db.rpc("fund_totals", { fund })).error).toBeTruthy();
});

test("roles can't do each other's jobs", async () => {
  for (const p of [supporter, rescuer, outsider]) await expect(call(p, "run_allocation", { fund })).rejects.toThrow("operator");
  await expect(call(operator, "save_animal", { fund, name: "X", facts, listed_on: "2026-01-01" })).rejects.toThrow("rescuer");
  await expect(call(rival, "submit_claim", { animal, purpose: "Mine", pay_to: "vet", amount_sen: 5000, receipt: bill(2), look_hash: look })).rejects.toThrow("Only the rescuer");
  await expect(call(rival, "publish_appeal", { animal, versions: ["A long enough appeal."], everything_is_true: true })).rejects.toThrow("Only the rescuer");
  await expect(call(rescuer, "switch_demo_role", { fund, role: "operator" })).rejects.toThrow("only be switched in the demo");
  await expect(call(outsider, "give", { fund, amount_sen: 1500, cadence: "once", event_key: "outsider-1" })).rejects.toThrow("Join");
  expect(await call(outsider, "fund_totals", { fund })).toMatchObject([{ gifts_sen: 0, balance_sen: 0 }]);
});

test("a repeated payment event is recorded once, even when sent at the same moment", async () => {
  const gift = { fund, amount_sen: 1500, cadence: "quarterly", event_key: "same-key-123" };
  const ids = await Promise.all([1, 2, 3, 4].map(() => call(supporter, "give", gift)));
  expect(new Set(ids).size).toBe(1);
  expect(await call(supporter, "fund_totals", { fund })).toMatchObject([{ gifts_sen: 4500, fees_sen: 229, balance_sen: 4271 }]);
  await expect(call(supporter, "give", { ...gift, amount_sen: 100, event_key: "too-small-1" })).rejects.toThrow("RM5");
  await expect(call(supporter, "give", { ...gift, amount_sen: null, event_key: "no-amount-1" })).rejects.toThrow("RM5");
});

test("allocation caps each rescuer first, then uses what's left, and pays each claim once", async () => {
  // RM42.71 in the fund. Two rescuers ask for RM100 each, so both passes are needed and the money runs out.
  const theirs = await call(rival, "save_animal", { fund, name: "Old Boy", facts: { ...facts, Age: 96, Health: 2 }, listed_on: "2025-01-01" });
  await call(rival, "submit_claim", { animal: theirs, purpose: "Tablets", pay_to: "vet", amount_sen: 10000, receipt: bill(1), look_hash: look });
  await call(operator, "run_allocation", { fund });
  const queue = async () => (await operator.db.from("allocations").select("*").eq("fund_id", fund).order("place")).data!;
  const first = await queue();
  expect(first).toHaveLength(2);
  expect(first[0].proposed_sen + first[1].proposed_sen).toBe(4271);
  expect(first[1].proposed_sen).toBe(427); // 10% cap. The first in line gets the rest.
  await call(operator, "run_allocation", { fund });
  expect((await queue()).map((a) => [a.claim_id, a.proposed_sen])).toEqual(first.map((a) => [a.claim_id, a.proposed_sen]));

  const [top, second] = await queue();
  await expect(call(operator, "decide", { allocation: second.id, decision: "held" })).rejects.toThrow("reason");
  const tries = await Promise.allSettled([1, 2, 3].map(() => call(operator, "decide", { allocation: top.id, decision: "approved" })));
  expect(tries.filter((t) => t.status === "fulfilled")).toHaveLength(1);
  expect(await call(operator, "fund_totals", { fund })).toMatchObject([{ payouts_sen: top.proposed_sen, balance_sen: 427, animals_helped: 1 }]);
  await expect(call(rescuer, "decide", { allocation: second.id, decision: "approved" })).rejects.toThrow("operator");
  expect(await call(operator, "receipt_matches", { fund })).toHaveLength(2);
});

test("unverified rescuers, stale animals and adopted animals don't reach the queue", async () => {
  const eligible = async () => {
    await call(operator, "run_allocation", { fund });
    return (await sql("select 1 from allocations where fund_id = $1 and claim_id = $2 and decision is null", [fund, claim])).length;
  };
  await sql("delete from allocations where claim_id = $1", [claim]);
  await sql("update claims set status = 'submitted', paid_sen = 0 where id = $1", [claim]);
  expect(await eligible()).toBe(1);
  await sql("update animals set in_care_confirmed_at = now() - interval '15 days' where id = $1", [animal]);
  expect(await eligible()).toBe(0);
  await call(rescuer, "confirm_in_care", { animal });
  expect(await eligible()).toBe(1);
  await call(rescuer, "confirm_in_care", { animal, adopted: true });
  expect(await eligible()).toBe(0);
  await call(rescuer, "confirm_in_care", { animal });
  const [{ id }] = await sql("select id from rescuers where fund_id = $1 and user_id = $2", [fund, rescuer.id]);
  await call(operator, "set_verified", { rescuer: id, verified: false });
  expect(await eligible()).toBe(0);
  await expect(call(rescuer, "set_verified", { rescuer: id, verified: true })).rejects.toThrow("operator");
});

test("ledger entries can't be edited or deleted, even by the database owner", async () => {
  await expect(sql("update ledger set amount_sen = 999999 where fund_id = $1 and kind = 'gift'", [fund])).rejects.toThrow("can't be changed");
  await expect(sql("delete from ledger where fund_id = $1", [fund])).rejects.toThrow("can't be changed");
});

test("appeals need a promise that they're true, and each person always sees the same version", async () => {
  const versions = ["Milo has waited all year for a home.", "Could you help Milo this month?"];
  await expect(call(rescuer, "publish_appeal", { animal, versions, everything_is_true: false })).rejects.toThrow("true");
  await call(rescuer, "publish_appeal", { animal, versions, everything_is_true: true });
  const [once] = await call(supporter, "see_appeal", { animal });
  const [twice] = await call(supporter, "see_appeal", { animal });
  expect(twice).toEqual(once);
  await call(supporter, "opened_give", { appeal: once.id });
  await call(rescuer, "see_appeal", { animal }); // The rescuer's own look doesn't count.
  const results = await call(rescuer, "appeal_results", { animal });
  expect(results.map((r: { views: number }) => r.views).sort()).toEqual([0, 1]);
  expect(await call(outsider, "see_appeal", { animal })).toEqual([]);
});

test("the database scores animals exactly as the training code does", async () => {
  const examples = JSON.parse(readFileSync(`${root}models/longwait_parity.json`, "utf8"));
  const rows = await sql(
    "select private.wait_risk(e -> 'facts', m.model) got, (e ->> 'risk')::float8 want from private.models m, jsonb_array_elements($1::jsonb) e where m.active",
    [JSON.stringify(examples)],
  );
  expect(rows).toHaveLength(300);
  expect(Math.max(...rows.map((r) => Math.abs(r.got - r.want)))).toBeLessThan(1e-9);
  const [{ same }] = await sql("select model = $1::jsonb same from private.models where active", [readFileSync(`${root}models/longwait.json`, "utf8")]);
  expect(same).toBe(true);
});

test("animal facts are checked, so a bad value can't break or skew the score", async () => {
  for (const bad of [{ Age: -1 }, { Age: "12" }, { Type: 3 }, { Quantity: 0 }, { State: null }])
    await expect(call(rescuer, "save_animal", { fund, name: "X", facts: { ...facts, ...bad }, listed_on: "2026-01-01" })).rejects.toThrow();
});

test("the demo gives each visitor one private fund, and the role switch really changes access", async () => {
  const [a, b] = await Promise.all([person(), person()]);
  const [mine, again, theirs] = await Promise.all([call(a, "start_demo"), call(a, "start_demo"), call(b, "start_demo")]);
  expect(again).toBe(mine);
  expect(theirs).not.toBe(mine);
  expect((await b.db.from("animals").select("id").eq("fund_id", mine)).data).toEqual([]);
  expect((await a.db.from("claims").select("id")).data).toEqual([]);
  await call(a, "switch_demo_role", { fund: mine, role: "operator" });
  expect((await a.db.from("claims").select("id")).data!.length).toBe(10);
  await call(a, "switch_demo_role", { fund: mine, role: "rescuer" });
  expect((await a.db.from("claims").select("id")).data!.length).toBe(2);
  await expect(call(a, "switch_demo_role", { fund: theirs, role: "operator" })).rejects.toThrow();
});
