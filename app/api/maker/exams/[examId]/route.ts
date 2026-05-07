import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { UpdateExamPayload } from "@/lib/exam-maker-payload";
import { updateExamSchema } from "@/lib/exam-maker-payload";
import { createExamQuestionTree } from "@/lib/maker-insert-questions";
import { createServerSupabase } from "@/lib/supabase/server";

async function attemptsCount(supabase: ReturnType<typeof createServerSupabase>, examId: string) {
  const { count, error } = await supabase
    .from("attempts")
    .select("*", { count: "exact", head: true })
    .eq("exam_id", examId);

  if (error) {
    return null;
  }
  return count ?? 0;
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  const supabase = createServerSupabase();

  // Remove attempts first (`attempt_answers` cascade); then drop exam (`questions` / `mcq_options` cascade).
  const { error: attemptsDelError } = await supabase.from("attempts").delete().eq("exam_id", examId);

  if (attemptsDelError) {
    return NextResponse.json({ error: attemptsDelError.message }, { status: 500 });
  }

  const { error } = await supabase.from("exams").delete().eq("id", examId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  const parsed = updateExamSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const body = parsed.data;
  const supabase = createServerSupabase();

  const nAttempts = await attemptsCount(supabase, examId);
  if (nAttempts === null) {
    return NextResponse.json({ error: "Could not verify attempts" }, { status: 500 });
  }

  const replacesQuestions = body.questions !== undefined;

  if (replacesQuestions && nAttempts > 0) {
    return NextResponse.json(
      {
        error:
          "Cannot edit questions: students have already started this exam. You can still change title, timing, visibility, description, or passcode.",
      },
      { status: 409 },
    );
  }

  type ExamPatch = {
    title: string;
    description: string;
    grade: string;
    time_limit_minutes: number;
    is_published: boolean;
    passcode_hash?: string;
  };

  const updateRow: ExamPatch = {
    title: body.title,
    description: body.description,
    grade: body.grade,
    time_limit_minutes: body.timeLimit,
    is_published: body.isPublished,
  };

  if (typeof body.passcode === "string" && body.passcode.trim().length >= 3) {
    updateRow.passcode_hash = await bcrypt.hash(body.passcode.trim(), 10);
  }

  const { error: examError } = await supabase.from("exams").update(updateRow).eq("id", examId);

  if (examError) {
    return NextResponse.json({ error: examError.message }, { status: 500 });
  }

  if (replacesQuestions && body.questions && nAttempts === 0) {
    const del = await replaceQuestionsWithTree(supabase, examId, body.questions);
    if (del) {
      return NextResponse.json({ error: del }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true });
}

async function replaceQuestionsWithTree(
  supabase: ReturnType<typeof createServerSupabase>,
  examId: string,
  questions: NonNullable<UpdateExamPayload["questions"]>,
): Promise<string | null> {
  const { error: delQuestions } = await supabase.from("questions").delete().eq("exam_id", examId);

  if (delQuestions) {
    return delQuestions.message;
  }

  const { error: treeErr } = await createExamQuestionTree(supabase, examId, questions);

  return treeErr;
}
