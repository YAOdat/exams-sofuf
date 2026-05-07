import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const { attemptId } = await params;
  const body = (await request.json()) as {
    access_token?: string;
    question_id?: string;
    selected_option_id?: string;
    answer_text?: string;
  };

  if (!body.access_token || !body.question_id) {
    return NextResponse.json({ error: "Missing token/question" }, { status: 400 });
  }

  const supabase = createServerSupabase();
  const { error } = await supabase.rpc("upsert_attempt_answer", {
    p_attempt_id: attemptId,
    p_access_token: body.access_token,
    p_question_id: body.question_id,
    p_selected_option_id: body.selected_option_id ?? null,
    p_answer_text: body.answer_text ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
