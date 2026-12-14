import { z } from "zod";

/**
 * Shared request contracts for the two API implementations
 * (packages/api Express and packages/api-worker Hono/Cloudflare).
 * Both import from "@recount/shared/contracts" so validation cannot drift
 * between them (IMP-001/IMP-003). Contract tests live in
 * packages/api-worker/src/__tests__/contract.test.ts and run the same
 * cases against both handlers.
 */

export const strongPasswordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be at most 128 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .regex(/[^A-Za-z0-9]/, "Password must include at least one special character");

export const signupSchema = z
  .object({
    email: z.string().email(),
    password: strongPasswordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().email(),
    password: z.string().min(1),
  })
  .strict();

export const refreshSchema = z
  .object({
    refresh_token: z.string().min(1),
  })
  .strict();

/** Daily intention goals: at most 20 goals, each 1-500 characters. */
export const goalsSchema = z.array(z.string().min(1).max(500)).max(20);

export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const dateParamsSchema = z
  .object({
    date: dateStringSchema,
  })
  .strict();

export const intentionsCreateSchema = z
  .object({
    date: dateStringSchema,
    goals: goalsSchema,
  })
  .strict();

export const reportGenerateSchema = z
  .object({
    date: dateStringSchema,
  })
  .strict();

/** Checkout creation takes no client-supplied fields. */
export const checkoutCreateSchema = z.preprocess(
  (val) => (val == null || typeof val !== "object" ? {} : val),
  z.object({}).strict()
);
