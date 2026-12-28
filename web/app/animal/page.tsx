"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Bar, Loading, Problem } from "@/components/bits";
import { Pet } from "@/components/Pet";
import { WaitDots } from "@/components/WaitDots";
import { describe } from "@/lib/facts";
import { daysSince, plural, ringgit } from "@/lib/format";
import { ok, useLoad, useSession } from "@/lib/session";

function Animal() {
  const id = useSearchParams().get("id") ?? "";
  const { db } = useSession();
  const { data, error, reload } = useLoad(async (db, fund) => {
    if (!/^[0-9a-f-]{36}$/.test(id)) return { animal: null };
    const [animal, appeal, costs] = await Promise.all([
      ok(db.from("animals").select("id, name, facts, listed_on, adopted").eq("fund_id", fund).eq("id", id)),
      ok(db.rpc("see_appeal", { animal: id })),
      ok(db.rpc("animal_costs", { fund })),
    ]);
    return { animal: animal[0] ?? null, appeal: appeal[0], cost: costs.find((c) => c.animal_id === id) };
  }, id);
  if (!data) return error ? <Problem text={error} retry={reload} /> : <Loading what="this animal" />;
  const { animal, appeal, cost } = data;
  if (!animal) return <section className="gate"><h1>We can't find that animal</h1><p>They may have been adopted, or the link may be old.</p><Link className="primary" href="/">See who's waiting</Link></section>;
  const days = daysSince(animal.listed_on);

  return (
    <article className="animal">
      <Pet facts={animal.facts} name={animal.name} size={280} />
      <div>
        <h1>{animal.name}</h1>
        <p className="quiet">{describe(animal.facts)}</p>
        {appeal && <p className="appeal">{appeal.body}</p>}
        {cost ? (
          <div className="cost">
            <p><b>{ringgit(cost.covered_sen)}</b> of {ringgit(cost.needed_sen)} covered</p>
            <Bar covered={cost.covered_sen} needed={cost.needed_sen} />
          </div>
        ) : <p>{animal.name} has no bills to cover right now.</p>}
        <Link className="primary" href={`/give/?animal=${animal.id}`} onClick={() => { if (appeal) void db?.rpc("opened_give", { appeal: appeal.id }).then(() => {}); }}>
          Give to animals like {animal.name}
        </Link>
        <p className="quiet small">Your gift goes into the shared fund. It isn't held for one animal.</p>
      </div>
      <section>
        <h2>{plural(days, "day")} waiting</h2>
        <WaitDots days={days} name={animal.name} />
      </section>
    </article>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading what="this animal" />}><Animal /></Suspense>;
}
