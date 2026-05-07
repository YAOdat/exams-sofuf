import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import ExamShell from "@/components/exam/exam-shell";
import { createServerSupabase } from "@/lib/supabase/server";
import type { AttemptPayload } from "@/lib/types";

export default async function AttemptPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ token?: string }>;
}) {
  const { attemptId } = await params;
  const { token } = await searchParams;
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
  const { data: attemptRow } = await supabase
    .from("attempts")
    .select("student_full_name,status")
    .eq("id", attemptId)
    .eq("access_token", effectiveToken)
    .maybeSingle();

  if (attemptRow?.status && attemptRow.status !== "in_progress") {
    redirect(`/exam/${attemptId}/result?token=${encodeURIComponent(effectiveToken)}&message=already-took-exam`);
  }

  const { data, error } = await supabase.rpc("get_attempt_payload", {
    p_attempt_id: attemptId,
    p_access_token: effectiveToken,
  });

  if (error || !data) {
    redirect("/");
  }

  const payload = data as AttemptPayload;
  const studentName = attemptRow?.student_full_name ?? "Student";

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6">
      <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{payload.exam.title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">{payload.exam.description}</p>
      <p className="mb-4 mt-1 text-sm font-medium text-indigo-700 dark:text-indigo-300">
        Student: {studentName}
      </p>
      <ExamShell payload={payload} studentName={studentName} />
    </main>
  );
}
