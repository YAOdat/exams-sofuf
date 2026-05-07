import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const START_ERROR_MESSAGES: Record<string, string> = {
  "missing-fields": "Please fill in all fields before starting.",
  "invalid-passcode":
    "That passcode doesn’t match this exam. Check with your teacher and try again.",
  "exam-unavailable":
    "This exam isn’t available anymore. Ask your teacher, or refresh the page and pick an exam again.",
  "grade-mismatch": "Your selected grade doesn’t match this exam. Pick the grade the exam was made for.",
  "invalid-exam-id":
    "The exam you chose is invalid. Refresh the page, select an exam again, then try.",
  "exam-setup-error":
    "The exam couldn’t load because something is missing or not allowed on the exam server (often the database script wasn’t applied, or roles can’t call the exam functions). Ask your teacher to verify the Supabase setup.",
  "misconfigured-env":
    "This site can’t talk to Supabase securely (wrong or missing keys). Tell your teacher the app keys need to match the Supabase project.",
  "start-failed":
    "We couldn’t start the exam due to an unexpected error. Double-check your passcode and try again. If it keeps happening, ask your teacher for help.",
};

const FIELD =
  "rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-400";

type ExamOption = {
  id: string;
  title: string;
  grade: string;
};

/** e.g. 9a / 10a → 9A / 10A */
function displayGrade(code: string) {
  return code.toUpperCase();
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const rawCode = params.error?.trim().toLowerCase();
  const errorCode =
    rawCode && START_ERROR_MESSAGES[rawCode] ? rawCode : rawCode ? "start-failed" : undefined;
  const errorMessage = errorCode ? START_ERROR_MESSAGES[errorCode] : null;

  let exams: ExamOption[] = [];
  let examListProblem: string | null = null;

  try {
    const supabase = createServerSupabase();
    const { data, error } = await supabase
      .from("exams")
      .select("id,title,grade")
      .eq("is_published", true)
      .order("title", { ascending: true });

    if (error) {
      examListProblem = error.message || "Published exams couldn’t be loaded.";
    } else {
      exams = (data ?? []) as ExamOption[];
    }
  } catch (cause) {
    examListProblem = cause instanceof Error ? cause.message : "Published exams couldn’t be loaded.";
  }

  const canStart = exams.length > 0 && !examListProblem;

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900">Sofuf Exams</h1>
        <p className="mt-2 text-sm text-slate-600">
          Choose your exam, enter your name and grade, then use the passcode from your teacher.
        </p>

        {examListProblem && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
          >
            <span className="font-medium">Exam list unavailable: </span>
            {examListProblem}
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            {errorMessage}
          </div>
        )}

        <form method="post" action="/exam/start" className="mt-6 grid gap-3 rounded-lg bg-slate-50 p-4">
          <input
            name="fullname"
            required
            className={`${FIELD} placeholder:text-slate-500`}
            placeholder="Full name"
          />
          <select name="grade" required className={FIELD}>
            <option value="9a">Grade 9A</option>
            <option value="10a">Grade 10A</option>
          </select>

          <div>
            <label htmlFor="examId" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-700">
              Exam
            </label>
            <select id="examId" name="examId" required className={`${FIELD} w-full`} disabled={!canStart}>
              {!canStart ? (
                <option value="">No exams available yet</option>
              ) : (
                <>
                  <option value="">Select an exam…</option>
                  {exams.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.title} (Grade {displayGrade(exam.grade)})
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>

          <input
            name="passcode"
            required
            type="password"
            className={`${FIELD} placeholder:text-slate-500`}
            placeholder="Exam passcode"
            disabled={!canStart}
            autoComplete="off"
          />
          <button
            type="submit"
            className="rounded-md bg-indigo-600 px-4 py-2 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!canStart}
          >
            Start Exam
          </button>
        </form>
      </div>
    </main>
  );
}
