import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser(); // real check (the proxy only looks for a cookie)
  return <>{children}</>;
}
