import Link from "next/link";
import { ThemeToggle } from "@/components/ThemeToggle";

// The teal header on inner patient pages: brand, page title, optional line under it.
export function Band({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="band">
      <div className="band-inner">
        <div className="band-top">
          <Link href="/" className="brand">Sunrise Family Clinic</Link>
          <div className="header-actions">
            <ThemeToggle />
            <Link href="/" style={{ fontSize: "0.95rem" }}>Home</Link>
          </div>
        </div>
        <h1>{title}</h1>
        {sub && <p className="sub">{sub}</p>}
      </div>
    </header>
  );
}
