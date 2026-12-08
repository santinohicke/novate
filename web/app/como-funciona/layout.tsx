import type { Metadata } from "next";

// Canonical propio: sin esto, la página hereda el canonical "/" del layout raíz.
export const metadata: Metadata = { alternates: { canonical: "/como-funciona" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
