"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/roles";

export function StaffNav({ role }: { role: Role }) {
  const path = usePathname();
  const links = [
    ...(role === "admin" ? [{ href: "/dashboard/admin", label: "Setup" }] : []),
    ...(role !== "doctor" ? [{ href: "/dashboard/reception", label: "Bookings" }] : []),
    ...(role !== "doctor" ? [{ href: "/dashboard/analytics", label: "Analytics" }] : []),
    ...(role === "doctor" ? [{ href: "/dashboard/doctor", label: "My schedule" }] : []),
  ];
  return (
    <nav aria-label="Staff">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path === l.href ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
