import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LoginForm } from "./LoginForm";

const DEMO_ACCOUNTS = [
  { label: "Reception", email: "reception@sunrise.test" },
  { label: "Doctor (Dr. Anita)", email: "anita@sunrise.test" },
  { label: "Admin", email: "admin@sunrise.test" },
];

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));

  // Public demo only (DEMO_MODE=true): show the fake staff logins. Data resets daily.
  const demo = process.env.DEMO_MODE === "true"
    ? { accounts: DEMO_ACCOUNTS, password: process.env.SEED_PASSWORD || "sunrise-demo-123" }
    : null;

  return (
    <>
      <header className="letterhead">
        <div className="letterhead-inner">
          <div className="letterhead-top">
            <span style={{ fontFamily: "var(--serif)", fontWeight: 700, fontSize: "1.5rem", color: "var(--accent)" }}>Sunrise Family Clinic</span>
            <div className="header-actions" style={{ paddingBottom: 4 }}>
              <ThemeToggle />
              <a href="/" style={{ fontSize: "0.95rem" }}>Patient site</a>
            </div>
          </div>
        </div>
      </header>
      <main className="narrow" style={{ paddingTop: 28 }}>
        <h1>Staff login</h1>
        <LoginForm demo={demo} />
      </main>
    </>
  );
}
