import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

export default async function ResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ token?: string; message?: string }>;
}) {
  const { attemptId } = await params;
  const { token, message } = await searchParams;

  let effectiveToken = token;
  if (!effectiveToken) {
    const session = (await cookies()).get("exam_session")?.value;
    if (session) {
      const [cookieAttemptId, cookieToken] = session.split(":");
      if (cookieAttemptId === attemptId && cookieToken) {
        effectiveToken = cookieToken;
      }
    }
  }

  if (!effectiveToken) {
    redirect("/");
  }

  const supabase = createServerSupabase();

  const { data: attempt, error: attemptError } = await supabase
    .from("attempts")
    .select("id, exam_id, student_full_name, status")
    .eq("id", attemptId)
    .eq("access_token", effectiveToken)
    .maybeSingle();

  if (attemptError || !attempt?.exam_id) {
    redirect("/");
  }

  const { data: exam } = await supabase
    .from("exams")
    .select("title")
    .eq("id", attempt.exam_id)
    .maybeSingle();

  const { data: questions, error: questionsError } = await supabase
    .from("questions")
    .select("id,type")
    .eq("exam_id", attempt.exam_id);

  const { data: answers, error: answersError } = await supabase
    .from("attempt_answers")
    .select("question_id,is_correct,answer_text")
    .eq("attempt_id", attemptId);

  if (questionsError || answersError || !questions) {
    redirect("/");
  }

  const byQuestion = new Map(
    (answers ?? []).map((answer) => [answer.question_id as string, answer]),
  );

  let achievedUnits = 0;
  for (const question of questions) {
    const answer = byQuestion.get(question.id as string);
    if (!answer) continue;

    if (question.type === "essay") {
      if (String(answer.answer_text ?? "").trim() !== "") {
        achievedUnits += 1;
      }
    } else if (answer.is_correct === true) {
      achievedUnits += 1;
    }
  }

  const totalQuestions = Math.max(questions.length, 1);
  const scoreOutOf20 = round2((achievedUnits / totalQuestions) * 20);
  const alreadyTaken = message === "already-took-exam";

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl px-4 py-10">
      <div className="rounded-xl border border-slate-300 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
        {alreadyTaken && (
          <p className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            You already took the exam.
          </p>
        )}
        <p className="text-sm text-slate-600 dark:text-slate-300">Exam submitted successfully</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">
          {exam?.title ?? "Exam Result"}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Student: {attempt.student_full_name}
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-300">Status: {attempt.status}</p>

        <div className="mt-6 rounded-lg border border-indigo-200 bg-indigo-50 p-5 dark:border-indigo-700 dark:bg-indigo-950/40">
          <p className="text-sm font-medium text-indigo-700 dark:text-indigo-300">Final result</p>
          <p className="mt-2 text-4xl font-extrabold text-indigo-800 dark:text-indigo-200">
            {scoreOutOf20} / 20
          </p>
          <p className="mt-2 text-xs text-indigo-700 dark:text-indigo-300">
            Score calculated as: (answered correctly or completed essay questions / total questions) x 20.
          </p>
        </div>
      </div>
    </main>
  );
}
