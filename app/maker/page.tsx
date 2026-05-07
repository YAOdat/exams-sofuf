import ExamRowActions from "@/components/maker/exam-row-actions";
import Link from "next/link";
import { createServerSupabase } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function MakerPage() {
  const supabase = createServerSupabase();
  const { data } = await supabase
    .from("exams")
    .select("id,title,grade,time_limit_minutes,is_published,created_at")
    .order("created_at", { ascending: false })
    .limit(20);

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl bg-slate-100 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-slate-900">Exam Maker</h1>
        <div className="flex items-center gap-2">
          <Link className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900" href="/maker/results">
            Results
          </Link>
          <Link className="rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white" href="/maker/exams/new">
            New Exam
          </Link>
        </div>
      </div>

      <div className="mt-6 space-y-3">
        {data?.map((exam) => (
          <article
            key={exam.id}
            className="flex flex-col gap-3 rounded-md border border-slate-300 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900">{exam.title}</p>
              <p className="text-sm text-slate-600">
                Grade: {exam.grade} · {exam.time_limit_minutes} min
                {exam.is_published ? "" : " · draft (unpublished)"}
              </p>
            </div>
            <ExamRowActions examId={exam.id} />
          </article>
        ))}
      </div>
    </main>
  );
}
