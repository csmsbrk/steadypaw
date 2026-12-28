import { plural } from "@/lib/format";

/** One dot for every day an animal has waited. Months are spaced apart, and today is marked. */
export function WaitDots({ days, name }: { days: number; name: string }) {
  const months = Array.from({ length: Math.ceil(days / 30) }, (_, i) => Math.min(30, days - i * 30));
  return (
    <div className="dots" role="img" aria-label={`${name} has waited ${plural(days, "day")}. Each dot is one day.`}>
      {months.map((n, m) => (
        <span className="month" key={m}>
          {Array.from({ length: n }, (_, d) => <i key={d} className={m === months.length - 1 && d === n - 1 ? "today" : undefined} />)}
        </span>
      ))}
    </div>
  );
}
