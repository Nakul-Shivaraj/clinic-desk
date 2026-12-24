import { z } from "zod";
import { readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { createFaq, listFaqs } from "@/lib/services/admin";

export const GET = route(async () => listFaqs(await requireUser()));

const Body = z.object({ question: z.string().max(300), answer: z.string().max(1200) });

export const POST = route(async (req) => {
  const user = await requireUser();
  return createFaq(user, await readJson(req, Body));
});
