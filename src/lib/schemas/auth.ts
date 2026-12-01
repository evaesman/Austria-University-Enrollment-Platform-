import { z } from "zod";

/** Shared between client forms and server actions. */
export const signInSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(10).max(200),
  track: z.enum(["A", "B"]),
  packageId: z.string().optional(),
  acceptTerms: z.literal(true),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const resetRequestSchema = z.object({ email: z.string().trim().email() });
export const resetPasswordSchema = z.object({ token: z.string().min(10), password: z.string().min(10).max(200) });
