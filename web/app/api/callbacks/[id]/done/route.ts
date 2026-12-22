import { idParam, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { markCallbackDone } from "@/lib/services/callbacks";

type Ctx = { params: Promise<{ id: string }> };

export const POST = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return markCallbackDone(user, idParam((await params).id));
});
