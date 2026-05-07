import type { SupabaseClient } from "@supabase/supabase-js";
import { fillBlankAnswers, type CreateExamPayload } from "@/lib/exam-maker-payload";

type DraftQ = CreateExamPayload["questions"][number];

/** Inserts questions and MC options for one exam (used by create & full replace edit). */
export async function createExamQuestionTree(
  supabase: SupabaseClient,
  examId: string,
  questions: DraftQ[],
): Promise<{ error: string | null }> {
  for (let i = 0; i < questions.length; i++) {
    const question = questions[i];
    const position = i + 1;

    const imageUrlTrim = typeof question.imageUrl === "string" ? question.imageUrl.trim() : "";
    const image_url = imageUrlTrim.length > 0 ? imageUrlTrim : null;

    const { data: qRow, error: qErr } = await supabase
      .from("questions")
      .insert({
        exam_id: examId,
        position,
        type: question.type,
        prompt: question.prompt,
        mark: question.mark,
        image_url,
        correct_blank_answers:
          question.type === "fill_blank" ? fillBlankAnswers(question.correct_blanks ?? "") : null,
      })
      .select("id")
      .single();

    if (qErr || !qRow?.id) {
      return { error: qErr?.message ?? "Failed to create question" };
    }

    const questionId = qRow.id as string;

    if (question.type === "mcq") {
      const trimmed = question.options
        .map((o) => ({
          question_id: questionId,
          option_text: o.text.trim(),
          is_correct: o.is_correct,
        }))
        .filter((row) => row.option_text.length > 0)
        .map((row, idx) => ({
          ...row,
          position: idx + 1,
        }));

      if (trimmed.length > 0) {
        const { error: optErr } = await supabase.from("mcq_options").insert(trimmed);

        if (optErr) {
          return { error: optErr.message };
        }
      }
    }
  }

  return { error: null };
}
