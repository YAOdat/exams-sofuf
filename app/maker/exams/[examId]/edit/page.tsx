import ExamBuilderForm from "@/components/maker/exam-builder-form";
import { mapExamRowsToDrafts } from "@/lib/map-exam-to-draft";
import { MAKER_EMPTY_QUESTION } from "@/lib/maker-draft-default";
import { createServerSupabase } from "@/lib/supabase/server";
import type { GradeLevel } from "@/lib/types";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

/** Sync default export avoids Turbopack dev bug: Performance.measure negative timestamp on named async layouts. */
export default function Page({ params }: { params: Promise<{ examId: string }> }) {
  return (
    <Suspense fallback={<MakerExamEditSkeleton />}>
      <MakerExamEditContent paramsPromise={params} />
    </Suspense>
  );
}

function MakerExamEditSkeleton() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl bg-slate-100 px-4 py-8">
      <div className="mb-4 h-9 w-48 animate-pulse rounded bg-slate-200" aria-hidden />
      <div className="h-[480px] animate-pulse rounded-xl border border-slate-300 bg-white" aria-hidden />
      <p className="sr-only">Loading editor…</p>
    </main>
  );
}

async function MakerExamEditContent({
  paramsPromise,
}: {
  paramsPromise: Promise<{ examId: string }>;
}) {
  const { examId } = await paramsPromise;
  const supabase = createServerSupabase();

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id,title,description,grade,time_limit_minutes,is_published")
    .eq("id", examId)
    .maybeSingle();

  if (examError || !exam?.id) {
    redirect("/maker");
  }

  const { count: attemptCount, error: attemptsError } = await supabase
    .from("attempts")
    .select("*", { count: "exact", head: true })
    .eq("exam_id", examId);

  if (attemptsError) {
    redirect("/maker");
  }

  const canEditQuestions = (attemptCount ?? 0) === 0;

  const { data: questionRows, error: questionsError } = await supabase
    .from("questions")
    .select("id,type,prompt,mark,position,correct_blank_answers,image_url")
    .eq("exam_id", examId)
    .order("position", { ascending: true });

  if (questionsError) {
    redirect("/maker");
  }

  const ids = questionRows?.map((row) => row.id as string) ?? [];

  const { data: optionRows } =
    ids.length > 0
      ? await supabase
          .from("mcq_options")
          .select("question_id,position,option_text,is_correct")
          .in("question_id", ids)
          .order("position", { ascending: true })
      : { data: [] as { question_id: string; position: number; option_text: string; is_correct: boolean }[] };

  const drafts =
    questionRows && questionRows.length > 0
      ? mapExamRowsToDrafts(questionRows as never, optionRows ?? [])
      : [{ ...MAKER_EMPTY_QUESTION }];

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl bg-slate-100 px-4 py-8">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Edit exam</h1>
        <Link href="/maker" className="text-sm font-medium text-indigo-700 hover:underline">
          Back to list
        </Link>
      </div>
      <ExamBuilderForm
        key={exam.id}
        mode="edit"
        examId={exam.id}
        initialTitle={exam.title}
        initialDescription={exam.description ?? ""}
        initialGrade={exam.grade as GradeLevel}
        initialTimeLimit={exam.time_limit_minutes}
        initialIsPublished={exam.is_published}
        initialQuestions={drafts}
        canEditQuestions={canEditQuestions}
      />
    </main>
  );
}
