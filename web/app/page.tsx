"use client";
import Link from "next/link";
import { Bar, Loading, Problem } from "@/components/bits";
import { Pet } from "@/components/Pet";
import { WaitDots } from "@/components/WaitDots";
import { describe } from "@/lib/facts";
import { daysSince, plural, ringgit } from "@/lib/format";
import { ok, useLoad } from "@/lib/session";

export default function FundHome() {
  const { data, error, reload } = useLoad(async (db, fund) => {
    const [totals, animals, costs] = await Promise.all([
      ok(db.rpc("fund_totals", { fund })),
      ok(db.from("animals").select("id, name, facts, listed_on").eq("fund_id", fund).eq("adopted", false).order("listed_on")),
      ok(db.rpc("animal_costs", { fund })),
    ]);
    return { totals: totals[0], animals, costs: new Map(costs.map((c) => [c.animal_id, c])) };
  });
  if (!data) return error ? <Problem text={error} retry={reload} /> : <Loading what="the fund" />;
  const { totals, animals, costs } = data;
  const first = animals[0];

  return (
    <>
      {first && (
        <section className="hero">
          <div>
            <h1>{first.name} has waited {plural(daysSince(first.listed_on), "day")}</h1>
            <p className="lead">Some animals find a home in a week. Others wait for months, and rescuers often pay for that care themselves. A small monthly gift helps cover it.</p>
            <p className="actions">
              <Link className="primary" href="/give/">Give RM15 a month</Link>
              <Link className="plain" href={`/animal/?id=${first.id}`}>Meet {first.name}</Link>
            </p>
          </div>
          <figure>
            <WaitDots days={daysSince(first.listed_on)} name={first.name} />
            <figcaption>Each dot is one day. Each block is 30 days.</figcaption>
          </figure>
        </section>
      )}

      <section className="money" aria-label="The fund so far">
        <p><b>{ringgit(totals.gifts_sen)}</b> given</p>
        <p><b>{ringgit(totals.fees_sen)}</b> payment fees</p>
        <p><b>{ringgit(totals.payouts_sen)}</b> paid for care</p>
        <p><b>{ringgit(totals.balance_sen)}</b> ready to use</p>
        <p><b>{totals.animals_helped}</b> {totals.animals_helped === 1 ? "animal" : "animals"} helped</p>
        <Link href="/ledger/">See every entry</Link>
      </section>

      <section>
        <h2>Waiting now</h2>
        <ul className="cards">
          {animals.map((a) => {
            const cost = costs.get(a.id);
            return (
              <li key={a.id}>
                <Link href={`/animal/?id=${a.id}`}>
                  <Pet facts={a.facts} name={a.name} size={88} />
                  <span>
                    <strong>{a.name}</strong>
                    <span className="quiet">{describe(a.facts)}</span>
                    <span className="wait">{plural(daysSince(a.listed_on), "day")} waiting</span>
                    {cost && <><Bar covered={cost.covered_sen} needed={cost.needed_sen} /><span className="quiet">{ringgit(cost.covered_sen)} of {ringgit(cost.needed_sen)} covered</span></>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="how">
        <h2>How your gift is used</h2>
        <ol>
          <li><strong>Gifts go into one fund.</strong> You can start from one animal's page, but the money is shared, so quieter animals aren't missed.</li>
          <li><strong>A model estimates who will wait longest.</strong> It uses facts such as age, breed and health. It ignores photos and wording, so a better advert can't jump the queue.</li>
          <li><strong>A person checks each bill.</strong> Vets are paid directly where possible. Every payment appears in the ledger.</li>
        </ol>
      </section>
    </>
  );
}
