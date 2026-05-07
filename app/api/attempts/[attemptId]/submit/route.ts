import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ attemptId: string }> },
) {
  const { attemptId } = await params;
  const body = (await request.json()) as { access_token?: string };

  if (!body.access_token) {
    return NextResponse.json({ error: "Missing token" }, { status: 400 });
  }

  const supabase = createServerSupabase();
  const { data: attempt, error: attemptError } = await supabase
    .from("attempts")
    .select("id, exam_id")
    .eq("id", attemptId)
    .eq("access_token", body.access_token)
    .maybeSingle();

  if (attemptError || !attempt?.exam_id) {
    return NextResponse.json({ error: "Invalid attempt or token" }, { status: 400 });
  }

  const { data: questions, error: questionsError } = await supabase
    .from("questions")
    .select("id,type")
    .eq("exam_id", attempt.exam_id);

  if (questionsError || !questions) {
    return NextResponse.json({ error: "Could not validate answers" }, { status: 500 });
  }

  const { data: answers, error: answersError } = await supabase
    .from("attempt_answers")
    .select("question_id,selected_option_id,answer_text")
    .eq("attempt_id", attemptId);

  if (answersError || !answers) {
    return NextResponse.json({ error: "Could not validate answers" }, { status: 500 });
  }

  const answerByQuestion = new Map(
    answers.map((row) => [row.question_id as string, row]),
  );

  const unansweredCount = questions.reduce((count, question) => {
    const answer = answerByQuestion.get(question.id as string);
    if (!answer) return count + 1;

    if (question.type === "mcq") {
      return answer.selected_option_id ? count : count + 1;
    }

    return String(answer.answer_text ?? "").trim() ? count : count + 1;
  }, 0);

  if (unansweredCount > 0) {
    return NextResponse.json(
      { error: "You must answer all questions before submitting.", unansweredCount },
      { status: 409 },
    );
  }

  const { error } = await supabase.rpc("submit_exam_attempt", {
    p_attempt_id: attemptId,
    p_access_token: body.access_token,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    ok: true,
    resultUrl: `/exam/${attemptId}/result?token=${encodeURIComponent(body.access_token)}`,
  });
}
