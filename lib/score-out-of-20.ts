export function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export function scoreOutOf20FromAnswers(params: {
  questions: Array<{ id: string; type: string }>;
  answers: Array<{ question_id: string; is_correct: boolean | null; answer_text: string | null }>;
}) {
  const byQuestion = new Map(params.answers.map((answer) => [answer.question_id, answer]));

  let achievedUnits = 0;
  for (const question of params.questions) {
    const answer = byQuestion.get(question.id);
    if (!answer) continue;

    if (question.type === "essay") {
      if (String(answer.answer_text ?? "").trim() !== "") {
        achievedUnits += 1;
      }
    } else if (answer.is_correct === true) {
      achievedUnits += 1;
    }
  }

  const totalQuestions = Math.max(params.questions.length, 1);
  return round2((achievedUnits / totalQuestions) * 20);
}
