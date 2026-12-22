// Input shapes for the public (patient / AI) API.
import { z } from "zod";

export const doctorIdSchema = z.coerce.number().int().positive();
export const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must look like 2026-12-21.");
export const instantSchema = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid time.")
  .transform((v) => new Date(v));
export const codeAndPhone = z.object({
  code: z.string().max(20),
  phone: z.string().max(30),
});
