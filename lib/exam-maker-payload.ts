import { z } from "zod";

export const draftQuestionSchema = z.object({
  prompt: z.string().min(3),
  type: z.enum(["mcq", "essay", "fill_blank"]),
  mark: z.number().min(1),
  options: z.array(z.object({ text: z.string(), is_correct: z.boolean() })).default([]),
  correct_blanks: z.string().default(""),
  /** Public URL after upload e.g. Supabase Storage `getPublicUrl` */
  imageUrl: z.string().max(4096).optional().default(""),
});

export const createExamSchema = z.object({
  title: z.string().min(3),
  description: z.string().default(""),
  grade: z.enum(["9a", "10a"]),
  timeLimit: z.number().min(1).max(300),
  passcode: z.string().min(3),
  questions: z.array(draftQuestionSchema).min(1),
});

/** Passcode omitted or \"\" keeps the existing hash. */
export const updateExamSchema = z.object({
  title: z.string().min(3),
  description: z.string().default(""),
  grade: z.enum(["9a", "10a"]),
  timeLimit: z.number().min(1).max(300),
  passcode: z.string().optional().default(""),
  isPublished: z.boolean(),
  /** When provided and edits are allowed, replaces all questions */
  questions: z.array(draftQuestionSchema).min(1).optional(),
});

export type MakerDraftQuestion = z.infer<typeof draftQuestionSchema>;
export type CreateExamPayload = z.infer<typeof createExamSchema>;
export type UpdateExamPayload = z.infer<typeof updateExamSchema>;

export function fillBlankAnswers(raw: string): string[] | null {
  const parts = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : null;
}
