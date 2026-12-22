// Small wrapper so every API route returns errors the same way.
import { ZodError, type ZodType } from "zod";
import { AppError, badRequest } from "@/lib/errors";

export function route<Ctx>(fn: (req: Request, ctx: Ctx) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      const data = await fn(req, ctx);
      return Response.json(data ?? { ok: true });
    } catch (err) {
      if (err instanceof AppError)
        return Response.json({ error: err.message, code: err.code }, { status: err.status });
      if (err instanceof ZodError)
        return Response.json({ error: err.issues[0]?.message ?? "Invalid input." }, { status: 400 });
      console.error(err);
      return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw badRequest("Request body must be JSON.");
  }
  return schema.parse(body);
}

export function idParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw badRequest("Invalid id.");
  return id;
}
