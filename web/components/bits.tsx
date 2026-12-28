"use client";
import type { ReactNode } from "react";
import { type Role, useSession } from "@/lib/session";

export function Problem({ text, retry }: { text: string; retry?: () => void }) {
  return (
    <div className="problem" role="alert">
      <p>{text}</p>
      {retry && <button className="plain" onClick={retry}>Try again</button>}
    </div>
  );
}

export const Loading = ({ what }: { what: string }) => <p className="loading" role="status">Loading {what}…</p>;

export function Bar({ covered, needed }: { covered: number; needed: number }) {
  return <div className="bar" aria-hidden="true"><span style={{ width: `${Math.min(100, (100 * covered) / Math.max(needed, 1))}%` }} /></div>;
}

/** Some screens belong to one role. In the demo, offer to switch instead of showing an empty page. */
export function RoleOnly({ role, title, children }: { role: Role; title: string; children: ReactNode }) {
  const s = useSession();
  if (s.error) return <Problem text={s.error} retry={s.retry} />;
  if (!s.fund) return <Loading what="the demo" />;
  if (s.role === role) return children;
  return (
    <section className="gate">
      <h1>{title}</h1>
      <p>This screen is for {role}s. In the demo you can try any role.</p>
      <button className="primary" disabled={s.switching} onClick={() => s.switchRole(role)}>View as {role}</button>
    </section>
  );
}
