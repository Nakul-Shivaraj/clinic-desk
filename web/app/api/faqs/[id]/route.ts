import { z } from "zod";
import { idParam, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { deleteFaq, updateFaq } from "@/lib/services/admin";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({
  question: z.string().max(300).optional(),
  answer: z.string().max(1200).optional(),
  active: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});

export const PATCH = route<Ctx>(async (req, { params }) => {
  const user = await requireUser();
  return updateFaq(user, idParam((await params).id), await readJson(req, Body));
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const user = await requireUser();
  return deleteFaq(user, idParam((await params).id));
});
