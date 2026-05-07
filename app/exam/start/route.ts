import { NextResponse } from "next/server";
import { verifyExamPasscode } from "@/lib/verify-exam-passcode";
import { createServerSupabase } from "@/lib/supabase/server";

export async function GET(request: Request) {
  return NextResponse.redirect(new URL("/", request.url));
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const fullname = String(formData.get("fullname") ?? "").trim();
  const grade = String(formData.get("grade") ?? "");
  const examId = String(formData.get("examId") ?? "").trim();
  const passcode = String(formData.get("passcode") ?? "");

  if (!fullname || !grade || !examId || !passcode) {
    return NextResponse.redirect(new URL("/?error=missing-fields", request.url));
  }

  const supabase = createServerSupabase();

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id, grade, time_limit_minutes, passcode_hash")
    .eq("id", examId)
    .eq("is_published", true)
    .maybeSingle();

  if (examError || !exam?.passcode_hash) {
    return NextResponse.redirect(new URL("/?error=exam-unavailable", request.url));
  }

  if (exam.grade !== grade) {
    return NextResponse.redirect(new URL("/?error=grade-mismatch", request.url));
  }

  const passOk = await verifyExamPasscode(supabase, passcode, exam.passcode_hash);

  if (!passOk) {
    return NextResponse.redirect(new URL("/?error=invalid-passcode", request.url));
  }

  const expiresAt = new Date(Date.now() + Number(exam.time_limit_minutes) * 60_000).toISOString();

  const { data: attempt, error: attemptError } = await supabase
    .from("attempts")
    .insert({
      exam_id: exam.id,
      student_full_name: fullname,
      student_grade: grade,
      expires_at: expiresAt,
    })
    .select("id, access_token")
    .single();

  if (attemptError || !attempt?.id || !attempt?.access_token) {
    if (process.env.NODE_ENV === "development") {
      console.error("[exam/start] insert attempt failed", attemptError);
    }
    return NextResponse.redirect(new URL("/?error=start-failed", request.url));
  }

  const destination = new URL(`/exam/${attempt.id}?token=${attempt.access_token}`, request.url);
  const response = NextResponse.redirect(destination);
  response.cookies.set("exam_session", `${attempt.id}:${attempt.access_token}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}
