import { idParam, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteException } from "@/lib/services/admin";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return deleteException(user, idParam((await params).id));
});
