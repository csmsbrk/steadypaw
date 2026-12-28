"use client";
import { useState } from "react";
import { Loading, Problem, RoleOnly } from "@/components/bits";
import { Pet } from "@/components/Pet";
import { describe } from "@/lib/facts";
import { daysSince, plural, ringgit } from "@/lib/format";
import { message, ok, useLoad, useSession } from "@/lib/session";

type Decision = "approved" | "held" | "rejected";

export default function Page() {
  return <RoleOnly role="operator" title="Review queue"><Review /></RoleOnly>;
}

function Review() {
  const { db, fund } = useSession();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const { data, error, reload } = useLoad(async (db, fund) => {
    const now = new Date();
    const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
    const [totals, claims, animals, risks, rescuers, receipts, matches, queue] = await Promise.all([
      ok(db.rpc("fund_totals", { fund })),
      ok(db.from("claims").select("*").eq("fund_id", fund).in("status", ["submitted", "part_paid", "held"])),
      ok(db.from("animals").select("id, name, facts, listed_on, in_care_confirmed_at, adopted").eq("fund_id", fund)),
      ok(db.from("animal_risk").select("animal_id, risk").eq("fund_id", fund)),
      ok(db.from("rescuers").select("id, display_name, verified").eq("fund_id", fund)),
      ok(db.from("receipts").select("claim_id, image").eq("fund_id", fund)),
      ok(db.rpc("receipt_matches", { fund })),
      ok(db.from("allocations").select("*").eq("fund_id", fund).eq("month", month).order("place")),
    ]);
    const items = claims.flatMap((claim) => {
      const animal = animals.find((a) => a.id === claim.animal_id);
      const rescuer = rescuers.find((r) => r.id === claim.rescuer_id);
      if (!animal || !rescuer) return [];
      const other = matches.find((m) => m.claim_id === claim.id);
      return [{
        claim, animal, rescuer,
        risk: risks.find((r) => r.animal_id === animal.id)?.risk ?? 0,
        receipt: receipts.find((r) => r.claim_id === claim.id)?.image,
        twin: other && claims.find((c) => c.id === other.other_claim_id)?.animal_id,
        slot: queue.find((q) => q.claim_id === claim.id),
      }];
    });
    const nameOf = (id?: string) => animals.find((a) => a.id === id)?.name;
    return { balance: totals[0].balance_sen, items: items.map((i) => ({ ...i, twin: nameOf(i.twin) })) };
  });
  if (!data) return error ? <Problem text={error} retry={reload} /> : <Loading what="the queue" />;

  const ready = data.items.filter((i) => i.slot && !i.slot.decision).sort((a, b) => a.slot!.place - b.slot!.place);
  const waiting = data.items.filter((i) => !i.slot || i.slot.decision);

  async function run(key: string, action: PromiseLike<{ error: unknown }>) {
    setBusy(key);
    const { error } = await action;
    setBusy(null);
    setFailed(error ? message(error) : null);
    reload();
  }
  const decide = (allocation: string, decision: Decision) =>
    run(allocation, db!.rpc("decide", { allocation, decision, reason: reasons[allocation] || undefined }));

  return (
    <>
      <div className="split">
        <h1>Review queue</h1>
        <button className="plain" disabled={busy !== null} onClick={() => run("rank", db!.rpc("run_allocation", { fund: fund! }))}>Rank again</button>
      </div>
      <p className="lead"><b>{ringgit(data.balance, true)}</b> is ready to use. Animals likely to wait longest come first. Nothing is paid until you approve it.</p>
      {failed && <Problem text={failed} />}
      {ready.length === 0 && <p>Nothing to review. If a claim has been sent or fixed since, choose "Rank again".</p>}
      <ol className="rows queue">
        {ready.map(({ claim, animal, rescuer, risk, receipt, twin, slot }) => {
          const id = slot!.id;
          return (
            <li key={claim.id}>
              <Pet facts={animal.facts} name={animal.name} size={96} />
              <div>
                <h2>{animal.name}: {claim.purpose}</h2>
                <p className="quiet">{describe(animal.facts)}. {rescuer.display_name}. {plural(daysSince(animal.listed_on), "day")} waiting.</p>
                <p><b>{Math.round(risk * 100)}%</b> chance of waiting over 100 days, estimated when listed</p>
                <p>Asked for {ringgit(claim.amount_sen)}{claim.paid_sen > 0 && `, ${ringgit(claim.paid_sen)} already paid`}. Pay the {claim.pay_to === "vet" ? "vet directly" : "rescuer back"}.</p>
                {slot!.over_cap && <p className="small quiet">Above this rescuer's 10% share, because the money would otherwise go unspent.</p>}
                {twin && <p className="warn">This receipt looks like the one for {twin}. That can be innocent, so check both.</p>}
                {receipt && <details><summary>See the receipt</summary><img src={receipt} alt={`Receipt for ${animal.name}`} /></details>}
                <label className="field">Note to the rescuer<input value={reasons[id] ?? ""} maxLength={200} onChange={(e) => setReasons({ ...reasons, [id]: e.target.value })} /><small>Needed to hold or reject</small></label>
                <p className="actions">
                  <button className="primary" disabled={busy !== null || slot!.proposed_sen === 0} onClick={() => decide(id, "approved")}>{slot!.proposed_sen === 0 ? "No money left this month" : `Approve ${ringgit(slot!.proposed_sen, slot!.proposed_sen % 100 !== 0)}`}</button>
                  <button className="plain" disabled={busy !== null} onClick={() => decide(id, "held")}>Hold</button>
                  <button className="plain" disabled={busy !== null} onClick={() => decide(id, "rejected")}>Reject</button>
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {waiting.length > 0 && (
        <section>
          <h2>Not in this month's queue</h2>
          <ul className="plainlist">
            {waiting.map(({ claim, animal, rescuer, slot }) => (
              <li key={claim.id}>
                <span><b>{animal.name}</b>, {claim.purpose.toLowerCase()}, {ringgit(claim.amount_sen)}</span>
                <span className="quiet">
                  {!rescuer.verified ? `${rescuer.display_name} isn't verified.`
                    : animal.adopted ? "Marked as adopted."
                    : daysSince(animal.in_care_confirmed_at) >= 14 ? `Last confirmed in care ${daysSince(animal.in_care_confirmed_at)} days ago. The rescuer needs to confirm.`
                    : claim.status === "held" ? `On hold: ${claim.reason}`
                    : slot?.decision === "approved" ? "Partly paid this month. The rest can go in next month."
                    : "New since the last ranking."}
                </span>
                {!rescuer.verified && <button className="plain" disabled={busy !== null} onClick={() => run(rescuer.id, db!.rpc("set_verified", { rescuer: rescuer.id, verified: true }))}>I've checked who they are</button>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="quiet small">The estimate tends to be too low for rescuers with only one listing and too high for very large ones. Use your judgement.</p>
    </>
  );
}
