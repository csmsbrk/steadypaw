import type { Json } from "@/lib/database.types";
import { asFacts } from "@/lib/facts";

const COATS = ["", "#3b3d46", "#8a5a3c", "#d79a4b", "#e8c468", "#ead9bd", "#949cab", "#f7f5f0"];
const BACKS = ["#cfe3f5", "#fbe3b0", "#cdeadf", "#f6d3cb"];

/** A drawing made from the animal's own facts: kind, colours, fur. It stands in for a photo of a made-up animal. */
export function Pet({ facts, name, size = 96 }: { facts: Json; name: string; size?: number }) {
  const f = asFacts(facts);
  const cat = f.Type === 2;
  const coat = COATS[f.Color1] ?? COATS[2];
  const patch = COATS[f.Color2] || coat;
  const dark = f.Color1 === 1;
  const line = dark ? "#1d1f27" : "#2b2d3a";
  const eye = dark ? "#f0c24b" : line;
  const seed = [...name].reduce((s, c) => s + c.charCodeAt(0), 0);
  const floppy = !cat && seed % 2 === 0;
  return (
    <svg className="pet" width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={`Drawing of ${name}`}>
      <rect width="100" height="100" fill={BACKS[seed % BACKS.length]} />
      <path d="M22 100c0-20 12-30 28-30s28 10 28 30z" fill={coat} />
      <path d="M39 100c0-14 4-22 11-22s11 8 11 22z" fill={patch} />
      {cat ? (
        <>
          <path d="M24 44 25 15l21 15zM76 44 75 15 54 30z" fill={coat} />
          <path d="M29 34l.6-11 9 6.500zM71 34l-.6-11-9 6.500z" fill="#e9a3a0" />
        </>
      ) : floppy ? null : (
        <path d="M27 42C22 28 24 16 29 14c6 2 13 9 16 17zM73 42c5-14 3-26-2-28-6 2-13 9-16 17z" fill={patch} />
      )}
      {f.FurLength > 1 && <path d="M21 52l-5 6 7 1-3 8 9-2zM79 52l5 6-7 1 3 8-9-2z" fill={coat} />}
      <ellipse cx="50" cy="50" rx={cat ? 29 : 27} ry={cat ? 25 : 28} fill={coat} />
      {f.Color2 > 0 && <path d={cat ? "M50 27c10 0 20 5 24 14-6 9-16 9-22 5z" : "M52 23c13 1 23 11 24 26-8 6-19 4-23-4z"} fill={patch} />}
      {floppy && <path d="M29 27c-11 1-17 14-14 31 2 8 11 7 13-1l5-22zM71 27c11 1 17 14 14 31-2 8-11 7-13-1l-5-22z" fill={patch} stroke={line} strokeOpacity=".12" />}
      <ellipse cx="50" cy="61" rx={cat ? 12 : 14} ry={cat ? 8 : 12} fill={dark ? "#565965" : "#fffaf2"} opacity=".85" />
      <ellipse cx="38" cy="47" rx="3.600" ry={cat ? 4.6 : 3.8} fill={eye} />
      <ellipse cx="62" cy="47" rx="3.600" ry={cat ? 4.6 : 3.8} fill={eye} />
      {dark ? <><circle cx="38" cy="47" r="1.800" fill={line} /><circle cx="62" cy="47" r="1.800" fill={line} /></>
        : <><circle cx="39.200" cy="45.600" r="1.100" fill="#fff" /><circle cx="63.200" cy="45.600" r="1.100" fill="#fff" /></>}
      <path d={cat ? "M46.500 56h7L50 60z" : "M44.500 54.500c2-2 9-2 11 0 0 3-3 5.500-5.500 5.500s-5.500-2.500-5.500-5.500z"} fill={cat ? "#d98380" : line} />
      <path d="M50 60v3.500m0 0c-1.500 3-5 3-6.500 1m6.500-1c1.500 3 5 3 6.500 1" fill="none" stroke={line} strokeWidth="1.500" strokeLinecap="round" />
      {cat && <path d="M34 59l-13-2m13 5-12 2m44-5 13-2m-13 5 12 2" stroke={line} strokeOpacity=".45" strokeWidth="1" strokeLinecap="round" />}
    </svg>
  );
}
