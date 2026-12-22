import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { homePathFor } from "@/lib/roles";

export default async function DashboardHome() {
  const user = await getCurrentUser();
  redirect(user ? homePathFor(user.role) : "/login");
}
