// The bot check on demo sign-in. Supabase checks each token with Cloudflare before it creates a visitor.
type Turnstile = {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
};
declare global { interface Window { turnstile?: Turnstile } }

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<Turnstile> | null = null;

function load() {
  return (loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      loading = null;
      script.remove();
      reject(new Error("The bot check couldn't load. Check your connection, or pause your ad blocker for this site, and try again."));
    };
    script.src = SCRIPT;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : fail());
    script.onerror = fail;
    document.head.append(script);
  }));
}

/** A fresh single-use token, or undefined when no site key is set. Most visitors see nothing. */
export async function botCheck(): Promise<string | undefined> {
  const sitekey = process.env.NEXT_PUBLIC_TURNSTILE_KEY;
  if (!sitekey) return undefined;
  const turnstile = await load();
  const box = document.createElement("div");
  box.className = "bot-check";
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  const widget = document.createElement("div");
  box.append(note, widget);
  document.body.append(box);
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      id = turnstile.render(widget, {
        sitekey,
        action: "demo-sign-in",
        appearance: "interaction-only",
        "before-interactive-callback": () => {
          box.classList.add("shown");
          note.textContent = "One quick check before your demo starts";
        },
        callback: resolve,
        "error-callback": () => {
          reject(new Error("The bot check didn't work. Try again, or open the site in another browser."));
          return true;
        },
      });
    });
  } finally {
    if (id) turnstile.remove(id);
    box.remove();
  }
}
