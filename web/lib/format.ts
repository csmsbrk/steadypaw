export const ringgit = (sen: number, cents = sen % 100 !== 0) =>
  `${sen < 0 ? "-" : ""}RM${(Math.abs(sen) / 100).toLocaleString("en-MY", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;

export const daysSince = (date: string) => Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 864e5));
export const shortDate = (date: string) => new Date(date).toLocaleDateString("en-NZ", { day: "numeric", month: "short", year: "numeric" });
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-NZ")} ${n === 1 ? one : many}`;

/** "RM15" or "15.50" typed by a person, as whole sen. Null when it isn't an amount. */
export function parseRinggit(text: string): number | null {
  const m = /^\s*(?:rm)?\s*(\d{1,6})(?:\.(\d{1,2}))?\s*$/i.exec(text.replaceAll(",", ""));
  return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : null;
}
