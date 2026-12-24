import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { StaffNav } from "@/components/StaffNav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getCurrentUser } from "@/lib/auth";

const ROLE_LABEL = { admin: "admin", receptionist: "reception", doctor: "doctor" } as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="brand">Sunrise Family Clinic</span>
          <StaffNav role={user.role} />
          <span className="who">
            {user.name.replace(/\s*\(.*\)$/, "")}, {ROLE_LABEL[user.role]}
          </span>
          <ThemeToggle />
          <LogoutButton />
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
