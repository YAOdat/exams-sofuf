import type { MakerDraftQuestion } from "@/lib/exam-maker-payload";
import { cloneMakerOptions, MAKER_EMPTY_QUESTION } from "@/lib/maker-draft-default";

/** DB row shapes from loader (minimal typing). */
type DbQuestion = {
  id: string;
  type: string;
  prompt: string;
  mark: number;
  correct_blank_answers: string[] | null;
  image_url?: string | null;
};

type DbOption = {
  question_id: string;
  position: number;
  option_text: string;
  is_correct: boolean;
};

/** Build editable draft question list + option rows grouped by DB question ids. */
export function mapExamRowsToDrafts(questions: DbQuestion[], options: DbOption[] | null): MakerDraftQuestion[] {
  const byQ = new Map<string, DbOption[]>();
  for (const row of options ?? []) {
    const list = byQ.get(row.question_id) ?? [];
    list.push(row);
    byQ.set(row.question_id, list);
  }

  return questions.map((question) => {
    const sortedOpts = [...(byQ.get(question.id) ?? [])].sort((a, b) => a.position - b.position);
    const type = question.type as MakerDraftQuestion["type"];

    if (type === "mcq") {
      const mapped =
        sortedOpts.length === 0
          ? cloneMakerOptions(MAKER_EMPTY_QUESTION.options)
          : sortedOpts.map((o) => ({ text: o.option_text, is_correct: o.is_correct }));

      return {
        prompt: question.prompt,
        type: "mcq",
        mark: Number(question.mark),
        options: mapped,
        correct_blanks: "",
        imageUrl: question.image_url ?? "",
      };
    }

    if (type === "fill_blank") {
      const arr = question.correct_blank_answers ?? [];
      return {
        prompt: question.prompt,
        type: "fill_blank",
        mark: Number(question.mark),
        options: cloneMakerOptions(MAKER_EMPTY_QUESTION.options),
        correct_blanks: arr.join(", "),
        imageUrl: question.image_url ?? "",
      };
    }

    return {
      prompt: question.prompt,
      type: "essay",
      mark: Number(question.mark),
      options: cloneMakerOptions(MAKER_EMPTY_QUESTION.options),
      correct_blanks: "",
      imageUrl: question.image_url ?? "",
    };
  });
}
