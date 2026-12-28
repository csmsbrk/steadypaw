"use client";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Loading, Problem, RoleOnly } from "@/components/bits";
import { Pet } from "@/components/Pet";
import { CAT_BREEDS, describe, DOG_BREEDS, type Facts, FIELDS, START } from "@/lib/facts";
import { daysSince, parseRinggit, plural, ringgit } from "@/lib/format";
import { prepareReceipt } from "@/lib/receipt";
import { message, ok, useLoad, useSession } from "@/lib/session";

const STATUS = { submitted: "Waiting for review", held: "On hold", rejected: "Not approved", part_paid: "Partly paid", paid: "Paid" };
const FRESH_DAYS = 14;
const VIEWS_NEEDED = 7600;

export default function Page() {
  return <RoleOnly role="rescuer" title="Your animals"><Rescue /></RoleOnly>;
}

function Rescue() {
  const { db } = useSession();
  const [open, setOpen] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async (db, fund) => {
    const [me] = await ok(db.from("rescuers").select("id, verified").eq("fund_id", fund));
    const [animals, claims] = await Promise.all([
      ok(db.from("animals").select("id, name, facts, listed_on, in_care_confirmed_at, adopted").eq("rescuer_id", me.id).order("listed_on")),
      ok(db.from("claims").select("id, animal_id, purpose, amount_sen, paid_sen, status, reason").eq("rescuer_id", me.id).order("created_at", { ascending: false })),
    ]);
    const tests = await Promise.all(animals.map((a) => ok(db.rpc("appeal_results", { animal: a.id }))));
    return { verified: me.verified, animals: animals.map((a, i) => ({ ...a, claims: claims.filter((c) => c.animal_id === a.id), test: tests[i] })) };
  });
  if (!data) return error ? <Problem text={error} retry={reload} /> : <Loading what="your animals" />;

  async function run(action: PromiseLike<{ error: unknown }>) {
    const { error } = await action;
    setFailed(error ? message(error) : null);
    if (!error) reload();
  }
  const done = () => { setOpen(null); reload(); };

  return (
    <>
      <div className="split">
        <h1>Your animals</h1>
        <button className="primary" onClick={() => setOpen(open === "new" ? null : "new")} aria-expanded={open === "new"}>Add an animal</button>
      </div>
      {!data.verified && <p className="warn">Your rescue isn't verified yet. You can send claims, but they wait until an operator has checked who you are.</p>}
      {failed && <Problem text={failed} />}
      {open === "new" && <NewAnimal done={done} />}
      <ul className="rows">
        {data.animals.map((a) => {
          const stale = daysSince(a.in_care_confirmed_at) >= FRESH_DAYS;
          return (
            <li key={a.id}>
              <Pet facts={a.facts} name={a.name} size={96} />
              <div>
                <h2>{a.name}</h2>
                <p className="quiet">{describe(a.facts)}. {a.adopted ? "Adopted" : `${plural(daysSince(a.listed_on), "day")} waiting`}</p>
                {!a.adopted && (
                  <p className={stale ? "warn" : "small"}>
                    {stale ? `Claims for ${a.name} are paused until you confirm they're still with you.` : `Confirmed in your care ${daysSince(a.in_care_confirmed_at) === 0 ? "today" : `${plural(daysSince(a.in_care_confirmed_at), "day")} ago`}.`}
                  </p>
                )}
                {a.claims.map((c) => (
                  <div className="claim" key={c.id}>
                    <span>{c.purpose}, {ringgit(c.amount_sen)}</span>
                    <span className={`tag ${c.status}`}>{STATUS[c.status]}{c.status === "part_paid" && `: ${ringgit(c.paid_sen)}`}</span>
                    {c.reason && <p className="quiet small">Operator: {c.reason}</p>}
                    {c.status === "held" && <button className="link" onClick={() => run(db!.rpc("resubmit_claim", { claim: c.id }))}>I've sorted this, send again</button>}
                  </div>
                ))}
                {a.test.length > 0 && (
                  <details>
                    <summary>{a.test.length === 2 ? "Appeal test" : "Your appeal"}</summary>
                    <ul className="test">{a.test.map((t) => <li key={t.version}><span>{t.body}</span><span className="quiet small">Seen by {plural(t.views, "supporter")}. {t.opened} went on to the Give screen.</span></li>)}</ul>
                    {a.test.length === 2 && <p className="quiet small">Each version needs about {VIEWS_NEEDED.toLocaleString("en-NZ")} supporters before we can fairly name a winner. Stopping early often picks the wrong one.</p>}
                  </details>
                )}
                <p className="actions">
                  {!a.adopted && <button className="plain" aria-expanded={open === a.id} onClick={() => setOpen(open === a.id ? null : a.id)}>Claim a cost</button>}
                  {!a.adopted && <button className="plain" onClick={() => run(db!.rpc("confirm_in_care", { animal: a.id }))}>Still in my care</button>}
                  <button className="link" onClick={() => run(db!.rpc("confirm_in_care", { animal: a.id, adopted: !a.adopted }))}>{a.adopted ? "Back in my care" : "Adopted"}</button>
                  <Link className="link" href="/coach/">Write an appeal</Link>
                </p>
                {open === a.id && <NewClaim animal={a.id} name={a.name} done={done} />}
              </div>
            </li>
          );
        })}
      </ul>
      {data.animals.length === 0 && <p>You haven't added any animals yet.</p>}
    </>
  );
}

function useSend(done: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return {
    busy, error,
    async send(work: () => PromiseLike<{ error: unknown }>) {
      setBusy(true);
      setError(null);
      try {
        const { error } = await work();
        if (error) throw error;
        done();
      } catch (e) {
        setError(message(e));
      } finally {
        setBusy(false);
      }
    },
  };
}

function NewClaim({ animal, name, done }: { animal: string; name: string; done: () => void }) {
  const { db } = useSession();
  const { busy, error, send } = useSend(done);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void send(async () => {
      const amount = parseRinggit(String(form.get("amount")));
      if (amount === null || amount < 100 || amount > 500000) throw new Error("Please enter an amount from RM1 to RM5,000.");
      const { image, lookHash } = await prepareReceipt(form.get("receipt") as File);
      return db!.rpc("submit_claim", { animal, purpose: String(form.get("purpose")), pay_to: String(form.get("payTo")), amount_sen: amount, receipt: image, look_hash: lookHash });
    });
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h3>Claim a cost for {name}</h3>
      <label className="field">What was it for?<input name="purpose" required minLength={3} maxLength={120} /></label>
      <label className="field">Amount in ringgit<input name="amount" required inputMode="decimal" /></label>
      <label className="field">Who should we pay?<select name="payTo"><option value="vet">The vet, directly</option><option value="rescuer">Me, I've already paid</option></select></label>
      <label className="field">Photo of the bill or receipt<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp" required /><small>For the demo, any picture will do. Please don't upload a real bill.</small></label>
      {error && <Problem text={error} />}
      <button className="primary" disabled={busy}>{busy ? "Sending…" : "Send claim"}</button>
    </form>
  );
}

function NewAnimal({ done }: { done: () => void }) {
  const { db, fund } = useSession();
  const { busy, error, send } = useSend(done);
  const [facts, setFacts] = useState<Facts>(START);
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const set = (name: keyof Facts, value: number) => setFacts((f) => ({ ...f, [name]: value }));
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void send(() => db!.rpc("save_animal", { fund: fund!, name: String(form.get("name")), listed_on: String(form.get("listed")), facts }));
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h2>Add an animal</h2>
      <div className="grid">
        <label className="field">Name<input name="name" required maxLength={40} /></label>
        <label className="field">Dog or cat?
          <select value={facts.Type} onChange={(e) => setFacts((f) => ({ ...f, Type: Number(e.target.value), Breed1: e.target.value === "1" ? 307 : 266 }))}><option value={1}>Dog</option><option value={2}>Cat</option></select>
        </label>
        <label className="field">Breed
          <select value={facts.Breed1} onChange={(e) => set("Breed1", Number(e.target.value))}>{(facts.Type === 1 ? DOG_BREEDS : CAT_BREEDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className="field">Age in months<input type="number" min={0} max={300} required value={Number.isNaN(facts.Age) ? "" : facts.Age} onChange={(e) => set("Age", e.target.valueAsNumber)} /></label>
        <label className="field">Looking for a home since<input name="listed" type="date" required defaultValue={today} max={today} /></label>
        <label className="field">How many in this listing?<input type="number" min={1} max={30} required value={Number.isNaN(facts.Quantity) ? "" : facts.Quantity} onChange={(e) => set("Quantity", e.target.valueAsNumber)} /></label>
        {FIELDS.map(([name, label, options]) => (
          <label className="field" key={name}>{label}
            <select value={facts[name]} onChange={(e) => set(name, Number(e.target.value))}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
        ))}
      </div>
      {error && <Problem text={error} />}
      <button className="primary" disabled={busy}>{busy ? "Saving…" : "Save animal"}</button>
    </form>
  );
}
