"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { Problem } from "@/components/bits";
import { checkText, judge, MAX_LENGTH, reasons, soundsLikeBait, type Verdict } from "@/lib/coach";
import type { Scorer } from "@/lib/scorer";
import { message, ok, useLoad, useSession } from "@/lib/session";

type Result = { texts: string[]; order: number[]; verdict: Verdict; why: { text: string; good: boolean }[][] };
const EXAMPLE = [
  "Please donate to help our shelter dogs.",
  "Milo sits by the gate every evening, waiting for someone to stop.",
  "Milo is a friendly dog who needs vaccinations.",
];
const HEADLINE: Record<Verdict, string> = {
  clear: "Version {n} is the clearer winner",
  close: "Too close to call",
  rough: "A rough guide only",
};
const NOTE: Record<Verdict, string> = {
  clear: "In our tests, gaps this size put the right version first at least two times in three.",
  close: "The top two score almost the same. Publish both and let real supporters decide.",
  rough: "The language model couldn't load, so this only looks at length, tone and punctuation.",
};

export default function Coach() {
  const [texts, setTexts] = useState(["", ""]);
  const [problems, setProblems] = useState<(string | null)[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState<"loading" | "scoring" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scorer = useRef<Promise<Scorer> | null>(null);
  const results = useRef<HTMLElement>(null);

  const change = (next: string[]) => { setTexts(next); setProblems([]); setResult(null); setError(null); };

  async function compare() {
    const found = texts.map(checkText);
    const same = texts.map((t, i) => texts.findIndex((u) => u.trim().toLowerCase() === t.trim().toLowerCase()) < i);
    const all = found.map((f, i) => f ?? (same[i] ? "This is the same as another version." : null));
    setProblems(all);
    if (all.some(Boolean)) return;
    setError(null);
    try {
      setBusy("loading");
      scorer.current ??= import("@/lib/scorer").then((m) => m.loadScorer());
      const ready = await scorer.current;
      if (ready.mode === "style") scorer.current = null; // try the full model again next time
      setBusy("scoring");
      const clean = texts.map((t) => t.trim());
      const scores: number[] = [];
      for (const t of clean) scores.push(await ready.score(t));
      setResult({
        texts: clean,
        ...judge(scores, ready.model.clear_gap, ready.mode),
        why: clean.map((_, i) => reasons(clean, i, ready.model)),
      });
      requestAnimationFrame(() => results.current?.focus());
    } catch (e) {
      scorer.current = null;
      setError(message(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="coach">
      <div>
        <h1>Which opening line should you use?</h1>
        <p className="lead">Write a few versions of your appeal's first line. The coach ranks them by how likely people are to click and read on. It doesn't predict donations.</p>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void compare(); }}>
        {texts.map((text, i) => (
          <div className="version" key={i}>
            <label htmlFor={`v${i}`}>Version {i + 1}</label>
            {texts.length > 2 && <button type="button" className="link" onClick={() => change(texts.filter((_, j) => j !== i))}>Remove<span className="sr"> version {i + 1}</span></button>}
            <textarea id={`v${i}`} rows={2} value={text} maxLength={MAX_LENGTH + 50} aria-invalid={!!problems[i]} aria-describedby={`n${i}`}
              onChange={(e) => change(texts.map((t, j) => (j === i ? e.target.value : t)))} />
            <p id={`n${i}`} className={problems[i] ? "bad" : "quiet small"}>{problems[i] ?? `${[...text].length} of ${MAX_LENGTH} characters`}</p>
          </div>
        ))}
        <p className="actions">
          <button className="primary" disabled={busy !== null}>{busy === "loading" ? "Getting the language model…" : busy === "scoring" ? "Comparing…" : "Compare versions"}</button>
          {texts.length < 5 && <button type="button" className="plain" onClick={() => change([...texts, ""])}>Add a version</button>}
          <button type="button" className="link" onClick={() => change(EXAMPLE)}>Try an example</button>
        </p>
        <p className="quiet small">The first comparison downloads about 38 MB, so use Wi-Fi if you can. What you type stays on your device unless you publish it.</p>
      </form>
      {error && <Problem text={error} />}
      {result && (
        <section className="result" ref={results} tabIndex={-1} aria-live="polite">
          <h2>{HEADLINE[result.verdict].replace("{n}", String(result.order[0] + 1))}</h2>
          <p>{NOTE[result.verdict]}</p>
          <ol>
            {result.order.map((i) => (
              <li key={i}>
                <p className="appeal">{result.texts[i]}</p>
                <p className="quiet small">Version {i + 1}</p>
                {result.why[i].length > 0 && <ul className="why">{result.why[i].map((r) => <li key={r.text} className={r.good ? "good" : "poor"}>{r.text}</li>)}</ul>}
                {soundsLikeBait(result.texts[i]) && <p className="warn">This sounds like clickbait. It may win clicks and still cost you trust.</p>}
              </li>
            ))}
          </ol>
          <p className="quiet small">The notes cover style only. Most of a score comes from the wording itself, which the model can't explain. It learned from US news headlines, so trust what you know about your supporters too.</p>
          <Publish result={result} />
        </section>
      )}
    </div>
  );
}

function Publish({ result }: { result: Result }) {
  const { db, role, fund, switching, switchRole, error: down } = useSession();
  const { data: animals } = useLoad(async (db, fund) => {
    if (role !== "rescuer") return [];
    const [me] = await ok(db.from("rescuers").select("id").eq("fund_id", fund));
    return me ? ok(db.from("animals").select("id, name").eq("rescuer_id", me.id).eq("adopted", false).order("name")) : [];
  });
  const [animal, setAnimal] = useState("");
  const [both, setBoth] = useState(result.verdict !== "clear");
  const [isTrue, setIsTrue] = useState(false);
  const [state, setState] = useState<{ busy?: boolean; done?: string; error?: string }>({});
  if (down) return null; // the coach still works when the database doesn't
  if (role !== "rescuer")
    return <p className="actions"><button className="plain" disabled={!fund || switching} onClick={() => switchRole("rescuer")}>View as rescuer to publish</button></p>;
  if (state.done) return <p className="ok" role="status">Published. <Link href={`/animal/?id=${state.done}`}>See the page</Link> or <Link href="/rescue/">go to your animals</Link>.</p>;

  async function publish() {
    if (!db) return;
    setState({ busy: true });
    const versions = result.order.slice(0, both ? 2 : 1).map((i) => result.texts[i]);
    const { error } = await db.rpc("publish_appeal", { animal, versions, everything_is_true: isTrue });
    setState(error ? { error: message(error) } : { done: animal });
  }
  return (
    <form className="publish" onSubmit={(e) => { e.preventDefault(); void publish(); }}>
      <h3>Publish it</h3>
      <label className="field">For
        <select required value={animal} onChange={(e) => setAnimal(e.target.value)}>
          <option value="">Choose an animal</option>
          {animals?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </label>
      <label className="tick"><input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} />Test the top two against each other, half the visitors each</label>
      <label className="tick"><input type="checkbox" required checked={isTrue} onChange={(e) => setIsTrue(e.target.checked)} />Everything here is true</label>
      {state.error && <Problem text={state.error} />}
      <button className="primary" disabled={state.busy}>{state.busy ? "Publishing…" : both ? "Publish both versions" : "Publish the top version"}</button>
    </form>
  );
}
