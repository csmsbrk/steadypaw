import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "./globals.css";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = {
  title: { default: "SteadyPaw", template: "%s | SteadyPaw" },
  description: "Small monthly gifts for the rescue animals likely to wait longest for a home.",
};
export const viewport: Viewport = { themeColor: "#14304f" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en-NZ"><body><Shell>{children}</Shell></body></html>;
}
