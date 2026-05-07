import { NextResponse } from "next/server";
import { scoreOutOf20FromAnswers } from "@/lib/score-out-of-20";
import { createServerSupabase } from "@/lib/supabase/server";

type AttemptRow = {
  id: string;
  exam_id: string;
  student_full_name: string;
  status: string;
  submitted_at: string | null;
};

export async function GET() {
  const supabase = createServerSupabase();

  const [{ data: attempts, error: attemptsError }, { data: exams, error: examsError }] = await Promise.all([
    supabase
      .from("attempts")
      .select("id,exam_id,student_full_name,status,submitted_at")
      .neq("status", "in_progress")
      .order("submitted_at", { ascending: false }),
    supabase.from("exams").select("id,title,grade"),
  ]);

  if (attemptsError || examsError) {
    return NextResponse.json({ error: attemptsError?.message ?? examsError?.message ?? "Load failed" }, { status: 500 });
  }

  const safeAttempts = (attempts ?? []) as AttemptRow[];
  const attemptIds = safeAttempts.map((a) => a.id);
  const examIds = [...new Set(safeAttempts.map((a) => a.exam_id))];

  const [{ data: questions, error: questionsError }, { data: answers, error: answersError }] = await Promise.all([
    examIds.length
      ? supabase.from("questions").select("id,exam_id,type").in("exam_id", examIds)
      : Promise.resolve({ data: [], error: null }),
    attemptIds.length
      ? supabase.from("attempt_answers").select("attempt_id,question_id,is_correct,answer_text").in("attempt_id", attemptIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (questionsError || answersError) {
    return NextResponse.json({ error: questionsError?.message ?? answersError?.message ?? "Load failed" }, { status: 500 });
  }

  const examById = new Map((exams ?? []).map((exam) => [exam.id as string, exam]));

  const questionsByExam = new Map<string, Array<{ id: string; type: string }>>();
  for (const q of questions ?? []) {
    const examId = q.exam_id as string;
    const list = questionsByExam.get(examId) ?? [];
    list.push({ id: q.id as string, type: q.type as string });
    questionsByExam.set(examId, list);
  }

  const answersByAttempt = new Map<
    string,
    Array<{ question_id: string; is_correct: boolean | null; answer_text: string | null }>
  >();
  for (const a of answers ?? []) {
    const attemptId = a.attempt_id as string;
    const list = answersByAttempt.get(attemptId) ?? [];
    list.push({
      question_id: a.question_id as string,
      is_correct: (a.is_correct as boolean | null) ?? null,
      answer_text: (a.answer_text as string | null) ?? null,
    });
    answersByAttempt.set(attemptId, list);
  }

  const attemptsWithScore = safeAttempts.map((attempt) => {
    const questionSet = questionsByExam.get(attempt.exam_id) ?? [];
    const answerSet = answersByAttempt.get(attempt.id) ?? [];
    const score = scoreOutOf20FromAnswers({ questions: questionSet, answers: answerSet });
    const exam = examById.get(attempt.exam_id);

    return {
      id: attempt.id,
      studentName: attempt.student_full_name,
      status: attempt.status,
      submittedAt: attempt.submitted_at,
      examId: attempt.exam_id,
      examTitle: exam?.title ?? "Unknown exam",
      examGrade: exam?.grade ?? "-",
      scoreOutOf20: score,
    };
  });

  const overallAverage =
    attemptsWithScore.length > 0
      ? Number(
          (
            attemptsWithScore.reduce((sum, attempt) => sum + attempt.scoreOutOf20, 0) /
            attemptsWithScore.length
          ).toFixed(2),
        )
      : 0;

  const summariesMap = new Map<string, { examTitle: string; grade: string; count: number; sum: number }>();
  for (const item of attemptsWithScore) {
    const row = summariesMap.get(item.examId) ?? {
      examTitle: item.examTitle,
      grade: item.examGrade,
      count: 0,
      sum: 0,
    };
    row.count += 1;
    row.sum += item.scoreOutOf20;
    summariesMap.set(item.examId, row);
  }

  const examSummaries = [...summariesMap.entries()].map(([examId, row]) => ({
    examId,
    examTitle: row.examTitle,
    grade: row.grade,
    attempts: row.count,
    averageOutOf20: Number((row.sum / Math.max(row.count, 1)).toFixed(2)),
  }));

  return NextResponse.json({
    attempts: attemptsWithScore,
    overallAverageOutOf20: overallAverage,
    totalAttempts: attemptsWithScore.length,
    examSummaries,
  });
}
