"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useState } from "react";
import { Loading, Problem } from "@/components/bits";
import { parseRinggit, ringgit, shortDate } from "@/lib/format";
import { message, ok, useSession } from "@/lib/session";

type Cadence = "once" | "monthly" | "quarterly";
const AMOUNTS = [1000, 1500, 2000, 3000];

function Give() {
  const { db, fund, error: down, retry } = useSession();
  const id = useSearchParams().get("animal");
  const animal = id && /^[0-9a-f-]{36}$/.test(id) ? id : undefined;
  const [cadence, setCadence] = useState<Cadence>("quarterly");
  const [amount, setAmount] = useState(1500);
  const [other, setOther] = useState<string | null>(null);
  const [fee, setFee] = useState<number | null>(null);
  // One reference per gift, so pressing the button twice can't pay twice.
  const [reference, setReference] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ charge: number; next: string | null } | null>(null);

  const chosen = other === null ? amount : parseRinggit(other);
  const valid = chosen !== null && chosen >= 500 && chosen <= 300000;
  const charge = valid ? chosen * (cadence === "quarterly" ? 3 : 1) : null;

  useEffect(() => {
    setFee(null);
    if (!db || charge === null) return;
    let live = true;
    db.rpc("gift_fee_sen", { charge_sen: charge, cadence }).then(({ data }) => live && setFee(data));
    return () => { live = false; };
  }, [db, charge, cadence]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!db || !fund || charge === null || chosen === null) return;
    setBusy(true);
    setError(null);
    try {
      const gift = await ok(db.rpc("give", { fund, amount_sen: chosen, cadence, event_key: reference, animal }));
      const saved = await ok(db.from("gifts").select("next_charge_on").eq("id", gift).single());
      setDone({ charge, next: saved.next_charge_on });
      setReference(crypto.randomUUID());
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  if (down) return <Problem text={down} retry={retry} />;
  if (done)
    return (
      <section className="gate" role="status">
        <h1>Thank you. {ringgit(done.charge)} is in the fund.</h1>
        <p>This was a simulated payment, so nothing was charged.{done.next && ` In the real service, the next one would be on ${shortDate(done.next)}.`}</p>
        <p className="actions"><Link className="primary" href="/ledger/">See it in the ledger</Link><button className="plain" onClick={() => setDone(null)}>Give again</button></p>
      </section>
    );

  return (
    <form className="give" onSubmit={submit}>
      <h1>Give a little, regularly</h1>
      <fieldset>
        <legend>How often?</legend>
        <div className="choices">
          {([["quarterly", "Every 3 months", "Lowest fees"], ["monthly", "Every month", ""], ["once", "Just once", ""]] as const).map(([value, label, note]) => (
            <label key={value}><input type="radio" name="cadence" checked={cadence === value} onChange={() => setCadence(value)} /><span>{label}{note && <small>{note}</small>}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{cadence === "once" ? "How much?" : "How much each month?"}</legend>
        <div className="choices">
          {AMOUNTS.map((value) => (
            <label key={value}><input type="radio" name="amount" checked={other === null && amount === value} onChange={() => { setOther(null); setAmount(value); }} /><span>{ringgit(value)}</span></label>
          ))}
          <label><input type="radio" name="amount" checked={other !== null} onChange={() => setOther("")} /><span>Other</span></label>
        </div>
        {other !== null && (
          <label className="field">Amount in ringgit
            <input inputMode="decimal" autoFocus value={other} onChange={(e) => setOther(e.target.value)} aria-describedby="limits" aria-invalid={other !== "" && !valid} />
            <small id="limits">From RM5 to RM3,000</small>
          </label>
        )}
      </fieldset>
      <dl className="sum" aria-live="polite">
        <div><dt>{cadence === "once" ? "You pay once" : cadence === "monthly" ? "You pay each month" : "You pay every 3 months"}</dt><dd>{charge === null ? "–" : ringgit(charge)}</dd></div>
        <div><dt>Payment fee</dt><dd>{fee === null ? "–" : ringgit(fee, true)}</dd></div>
        <div><dt>Goes to care</dt><dd>{fee === null || charge === null ? "–" : ringgit(charge - fee, true)}</dd></div>
      </dl>
      {error && <Problem text={error} />}
      <button className="primary" disabled={busy || !fund || !valid}>{busy ? "Sending…" : charge === null ? "Give" : `Give ${ringgit(charge)}`}</button>
      <p className="quiet small">Simulated payment. We don't ask for a card, and nothing is charged. Fees use a Malaysian payment provider's published prices.</p>
    </form>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading what="the form" />}><Give /></Suspense>;
}
