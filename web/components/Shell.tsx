"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { type Role, SessionProvider, useSession } from "@/lib/session";

const HOME: Record<Role, string> = { supporter: "/", rescuer: "/rescue/", operator: "/review/" };
const LINKS: [href: string, label: string, roles: Role[]][] = [
  ["/", "The fund", ["supporter", "rescuer", "operator"]],
  ["/rescue/", "Your animals", ["rescuer"]],
  ["/review/", "Review queue", ["operator"]],
  ["/coach/", "Appeal coach", ["supporter", "rescuer", "operator"]],
  ["/ledger/", "Ledger", ["supporter", "rescuer", "operator"]],
];

function Header() {
  const path = usePathname();
  const router = useRouter();
  const { role, fund, switching, switchRole } = useSession();
  return (
    <header>
      <p className="notice">This is a demo. The animals, people and payments are made up, and no money moves.</p>
      <div className="top">
        <Link href="/" className="brand"><span aria-hidden="true" className="mark"><i /><i /><i /><i /></span>SteadyPaw</Link>
        <nav aria-label="Main">
          {LINKS.filter(([, , roles]) => roles.includes(role)).map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <label className="role">
          <span>View as</span>
          <select value={role} disabled={!fund || switching}
            onChange={async (e) => { const next = e.target.value as Role; await switchRole(next); router.push(HOME[next]); }}>
            <option value="supporter">Supporter</option>
            <option value="rescuer">Rescuer</option>
            <option value="operator">Operator</option>
          </select>
        </label>
      </div>
    </header>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <a className="skip" href="#main">Skip to content</a>
      <Header />
      <main id="main">{children}</main>
      <footer>
        <p>SteadyPaw is an entry in the PetFinder.my AI Fur Good hackathon. It isn't an official PetFinder.my service.</p>
        <p>The models were trained on pet listings from PetFinder.my and headline tests from the Upworthy Research Archive (CC BY 4.0). They estimate waiting time and clicks. They don't predict donations.</p>
        <p>Cloudflare Turnstile checks that new visitors aren't bots.</p>
      </footer>
    </SessionProvider>
  );
}
