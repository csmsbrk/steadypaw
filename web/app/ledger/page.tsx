"use client";
import { useState } from "react";
import { Loading, Problem } from "@/components/bits";
import { ringgit, shortDate } from "@/lib/format";
import { ok, useLoad } from "@/lib/session";

const KINDS = [["all", "Everything"], ["gift", "Gifts"], ["fee", "Fees"], ["payout", "Paid for care"]] as const;
const PAGE = 50;

export default function Ledger() {
  const [kind, setKind] = useState<(typeof KINDS)[number][0]>("all");
  const [limit, setLimit] = useState(PAGE);
  const { data, error, reload } = useLoad(async (db, fund) => {
    let query = db.from("ledger").select("id, kind, amount_sen, note, happened_at").eq("fund_id", fund);
    if (kind !== "all") query = query.eq("kind", kind);
    const [rows, totals] = await Promise.all([
      ok(query.order("happened_at", { ascending: false }).order("id", { ascending: false }).limit(limit + 1)),
      ok(db.rpc("fund_totals", { fund })),
    ]);
    return { rows, totals: totals[0] };
  }, `${kind}${limit}`);
  if (!data) return error ? <Problem text={error} retry={reload} /> : <Loading what="the ledger" />;
  const { rows, totals: t } = data;

  return (
    <>
      <h1>Ledger</h1>
      <p className="lead">Every gift, fee and payment. Entries are added and never changed. All of them are simulated.</p>
      <p className="equation">
        <span><b>{ringgit(t.gifts_sen, true)}</b> given</span><i>−</i>
        <span><b>{ringgit(t.fees_sen, true)}</b> fees</span><i>−</i>
        <span><b>{ringgit(t.payouts_sen, true)}</b> paid for care</span><i>=</i>
        <span className="total"><b>{ringgit(t.balance_sen, true)}</b> ready to use</span>
      </p>
      <div className="choices" role="group" aria-label="Show">
        {KINDS.map(([value, label]) => <button key={value} className="chip" aria-pressed={kind === value} onClick={() => { setKind(value); setLimit(PAGE); }}>{label}</button>)}
      </div>
      <table>
        <thead><tr><th>Date</th><th>What</th><th className="n">Amount</th></tr></thead>
        <tbody>
          {rows.slice(0, limit).map((r) => <tr key={r.id} className={r.kind}><td>{shortDate(r.happened_at)}</td><td>{r.note}</td><td className="n">{ringgit(r.amount_sen, true)}</td></tr>)}
        </tbody>
      </table>
      {rows.length > limit && <button className="plain" onClick={() => setLimit(limit + PAGE)}>Show older entries</button>}
    </>
  );
}
