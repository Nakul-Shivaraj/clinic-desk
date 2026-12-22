import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { getCurrentUser } from "@/lib/auth";

const ROLE_LABEL = { admin: "Admin", receptionist: "Reception", doctor: "Doctor" } as const;

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <>
      <header className="topbar">
        <strong>Sunrise Family Clinic</strong>
        <nav>
          {user.role === "admin" && <Link href="/dashboard/admin">Setup</Link>}
          {user.role !== "doctor" && <Link href="/dashboard/reception">Bookings</Link>}
          {user.role === "doctor" && <Link href="/dashboard/doctor">My schedule</Link>}
        </nav>
        <span className="who">
          {user.name} <span className="role-tag">{ROLE_LABEL[user.role]}</span>
        </span>
        <LogoutButton />
      </header>
      <main className="page">{children}</main>
    </>
  );
}
