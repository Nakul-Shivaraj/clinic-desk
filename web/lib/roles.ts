import { forbidden } from "@/lib/errors";

export type Role = "admin" | "receptionist" | "doctor";

export type SessionUser = {
  id: number;
  email: string;
  name: string;
  role: Role;
  doctorId: number | null;
};

/** Throws 403 unless the user has one of the roles. Every service calls this. */
export function requireRole(user: SessionUser, roles: Role[]): void {
  if (!roles.includes(user.role)) throw forbidden();
}

export const BOOKING_STAFF: Role[] = ["admin", "receptionist"];

export function homePathFor(role: Role): string {
  return role === "admin" ? "/dashboard/admin" : role === "receptionist" ? "/dashboard/reception" : "/dashboard/doctor";
}
