import type { MakerDraftQuestion } from "@/lib/exam-maker-payload";

/** MCQ placeholders must never be reused by reference across questions — clone when copying. */
export function cloneMakerOptions(options: MakerDraftQuestion["options"]): MakerDraftQuestion["options"] {
  return options.map((option) => ({ ...option }));
}

export const MAKER_EMPTY_QUESTION: MakerDraftQuestion = {
  prompt: "",
  type: "mcq",
  mark: 1,
  options: [
    { text: "", is_correct: true },
    { text: "", is_correct: false },
  ],
  correct_blanks: "",
  imageUrl: "",
};
