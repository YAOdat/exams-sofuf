import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { createExamSchema } from "@/lib/exam-maker-payload";
import { createExamQuestionTree } from "@/lib/maker-insert-questions";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const parsed = createExamSchema.safeParse(await request.json());

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const body = parsed.data;
  const supabase = createServerSupabase();
  const passcode_hash = await bcrypt.hash(body.passcode, 10);

  const { data: examRow, error: examError } = await supabase
    .from("exams")
    .insert({
      title: body.title,
      description: body.description,
      grade: body.grade,
      time_limit_minutes: body.timeLimit,
      passcode_hash,
      is_published: true,
    })
    .select("id")
    .single();

  if (examError || !examRow?.id) {
    return NextResponse.json(
      { error: examError?.message ?? "Failed to create exam" },
      { status: 500 },
    );
  }

  const examId = examRow.id as string;

  const { error: treeError } = await createExamQuestionTree(supabase, examId, body.questions);

  if (treeError) {
    return NextResponse.json({ error: treeError }, { status: 500 });
  }

  return NextResponse.json({ examId });
}
