"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Database } from "./database.types";
import { botCheck } from "./turnstile";

export type Role = Database["public"]["Enums"]["member_role"];
export type Db = SupabaseClient<Database>;
type Session = {
  db: Db | null;
  fund: string | null;
  role: Role;
  error: string | null;
  switching: boolean;
  switchRole(role: Role): Promise<void>;
  retry(): void;
};
const Context = createContext<Session | null>(null);

let client: Db | null = null;
function getClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_KEY;
  if (!url || !key) throw new Error("The demo isn't connected to a database yet.");
  return (client ??= createClient<Database>(url, key));
}

let starting: Promise<{ db: Db; fund: string; role: Role }> | null = null;
async function start() {
  const db = getClient();
  const { data } = await db.auth.getSession();
  const signIn = async () => {
    const { error } = await db.auth.signInAnonymously({ options: { captchaToken: await botCheck() } });
    if (error) throw error;
  };
  if (data.session) {
    // A returning visitor already has a demo, so one trip to the server is enough.
    const mine = await db.from("members").select("fund_id, role, funds!inner(is_demo)").eq("funds.is_demo", true).limit(1);
    if (mine.data?.[0]) return { db, fund: mine.data[0].fund_id, role: mine.data[0].role };
  } else {
    await signIn();
  }
  let fund = await db.rpc("start_demo");
  if (fund.error && data.session) {
    // The saved visitor was cleared after 30 days. Start again as a new one.
    await db.auth.signOut({ scope: "local" });
    await signIn();
    fund = await db.rpc("start_demo");
  }
  if (fund.error) throw fund.error;
  return { db, fund: fund.data, role: "supporter" as Role }; // every new demo starts as a supporter
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ db: Db | null; fund: string | null; role: Role; error: string | null }>({
    db: null, fund: null, role: "supporter", error: null,
  });
  const [switching, setSwitching] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    starting ??= start();
    starting.then(
      (ready) => live && setState({ ...ready, error: null }),
      (e) => {
        starting = null;
        if (live) setState((s) => ({ ...s, error: message(e) }));
      },
    );
    return () => { live = false; };
  }, [attempt]);

  const switchRole = useCallback(async (role: Role) => {
    if (!state.db || !state.fund) return;
    setSwitching(true);
    const { error } = await state.db.rpc("switch_demo_role", { fund: state.fund, role });
    setSwitching(false);
    if (error) throw error;
    setState((s) => ({ ...s, role }));
  }, [state.db, state.fund]);

  const retry = useCallback(() => {
    setState((s) => ({ ...s, error: null }));
    setAttempt((n) => n + 1);
  }, []);
  const value = useMemo(() => ({ ...state, switching, switchRole, retry }), [state, switching, switchRole, retry]);
  return <Context value={value}>{children}</Context>;
}

export function useSession() {
  const s = useContext(Context);
  if (!s) throw new Error("useSession needs a SessionProvider");
  return s;
}

export function message(e: unknown): string {
  const text = e && typeof e === "object" && "message" in e ? String(e.message) : "Something went wrong.";
  if (/captcha/i.test(text)) return "The bot check didn't pass. Try again.";
  return /fetch|network/i.test(text) ? "We can't reach the server. Check your connection and try again." : text;
}

/** Loads something once the session is ready, and again whenever `reload` is called or the role changes. */
export function useLoad<T>(load: (db: Db, fund: string) => Promise<T>, key = "") {
  const { db, fund, role, error: sessionError, retry } = useSession();
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!db || !fund) return;
    let live = true;
    load(db, fund).then(
      (data) => live && setState({ data, error: null }),
      (e) => live && setState((s) => ({ ...s, error: message(e) })),
    );
    return () => { live = false; };
    // `load` is written inline by each page; `key` says when its inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, fund, role, key, count]);
  return { ...state, error: sessionError ?? state.error, reload: useCallback(() => (sessionError ? retry() : setCount((n) => n + 1)), [sessionError, retry]) };
}

/** Returns the data or throws the error, so pages can await several queries plainly. */
export async function ok<T>(query: PromiseLike<{ data: T; error: unknown }>): Promise<NonNullable<T>> {
  const { data, error } = await query;
  if (error) throw error;
  return data as NonNullable<T>;
}
