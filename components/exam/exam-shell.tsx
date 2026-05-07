"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AttemptPayload } from "@/lib/types";

type Props = {
  payload: AttemptPayload;
  studentName: string;
};

export default function ExamShell({ payload, studentName }: Props) {
  const [answers, setAnswers] = useState(payload.answers);
  const [activeQuestion, setActiveQuestion] = useState(payload.questions[0]?.id ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [submitWarning, setSubmitWarning] = useState("");

  const expiresAt = new Date(payload.expires_at).getTime();
  const [remainingMs, setRemainingMs] = useState(() => {
    const serverNow = new Date(payload.server_now).getTime();
    return Math.max(0, expiresAt - serverNow);
  });

  const unansweredCount = useMemo(() => {
    return payload.questions.reduce((count, question) => {
      const answer = answers[question.id];
      if (!answer) return count + 1;

      if (question.type === "mcq") {
        return answer.selected_option_id ? count : count + 1;
      }

      return String(answer.answer_text ?? "").trim() ? count : count + 1;
    }, 0);
  }, [answers, payload.questions]);

  const submitExam = useCallback(async () => {
    if (unansweredCount > 0) {
      setSubmitWarning("You must answer all questions before submitting.");
      return;
    }

    if (submitting) return;
    setSubmitting(true);
    setSubmitWarning("");

    const response = await fetch(`/api/attempts/${payload.attempt_id}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ access_token: payload.access_token }),
    });

    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      setSubmitting(false);
      setSubmitWarning(body?.error ?? "Could not submit exam. Please try again.");
      return;
    }

    const body = (await response.json().catch(() => null)) as { resultUrl?: string } | null;
    const nextUrl = body?.resultUrl ?? `/`;
    window.location.href = nextUrl;
  }, [payload.access_token, payload.attempt_id, submitting, unansweredCount]);

  useEffect(() => {
    const id = setInterval(() => {
      const diff = expiresAt - Date.now();
      setRemainingMs(diff);
      if (diff <= 0) {
        void submitExam();
      }
    }, 1000);

    return () => clearInterval(id);
  }, [expiresAt, submitExam]);

  useEffect(() => {
    const block = (event: Event) => event.preventDefault();
    const blockKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && ["c", "x", "v", "p", "s"].includes(key)) {
        event.preventDefault();
      }
      if (event.key === "PrintScreen") {
        event.preventDefault();
      }
    };

    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("contextmenu", block);
    document.addEventListener("dragstart", block);
    window.addEventListener("keydown", blockKey);

    return () => {
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("dragstart", block);
      window.removeEventListener("keydown", blockKey);
    };
  }, []);

  const remainingText = useMemo(() => {
    const total = Math.max(0, Math.floor(remainingMs / 1000));
    const mins = String(Math.floor(total / 60)).padStart(2, "0");
    const secs = String(total % 60).padStart(2, "0");
    return `${mins}:${secs}`;
  }, [remainingMs]);

  const current = payload.questions.find((question) => question.id === activeQuestion) ?? payload.questions[0];

  async function saveAnswer(questionId: string, body: { answer_text?: string; selected_option_id?: string }) {
    setSubmitWarning("");
    setAnswers((prev) => ({ ...prev, [questionId]: body }));
    await fetch(`/api/attempts/${payload.attempt_id}/answers`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, access_token: payload.access_token, question_id: questionId }),
    });
  }

  if (!current) {
    return (
      <p className="rounded-md bg-white p-6 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300">
        No questions found for this exam.
      </p>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
      <aside className="rounded-xl border border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-xs uppercase tracking-wide text-slate-600 dark:text-slate-300">Time Left</p>
        <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{remainingText}</p>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{studentName}</p>
        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Switch questions below:</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {payload.questions.map((question, index) => (
            <button
              key={question.id}
              type="button"
              onClick={() => setActiveQuestion(question.id)}
              className={`rounded-md px-3 py-1 text-sm ${
                activeQuestion === question.id
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
              }`}
            >
              Q{index + 1}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={submitExam}
          className="mt-6 w-full rounded-md bg-emerald-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={submitting}
        >
          Submit Exam
        </button>
        {submitWarning && (
          <p className="mt-3 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
            {submitWarning}
          </p>
        )}
      </aside>

      <section className="rounded-xl border border-slate-300 bg-white p-6 dark:border-slate-700 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">Mark: {current.mark}</p>
        <h3 className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-100">{current.prompt}</h3>

        {current.image_url?.trim() && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.image_url.trim()}
              alt=""
              className="mx-auto max-h-[min(24rem,calc(100vh-220px))] max-w-full object-contain select-none"
              draggable={false}
            />
          </div>
        )}

        {current.type === "mcq" && (
          <div className="mt-4 space-y-2">
            {current.mcq_options?.map((option) => (
              <label
                key={option.id ?? option.position}
                className="flex cursor-pointer items-center gap-3 rounded-md border border-slate-300 bg-slate-50 p-3 text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
              >
                <input
                  type="radio"
                  name={`question-${current.id}`}
                  checked={answers[current.id]?.selected_option_id === option.id}
                  onChange={() => saveAnswer(current.id, { selected_option_id: option.id })}
                />
                <span>{option.option_text}</span>
              </label>
            ))}
          </div>
        )}

        {current.type !== "mcq" && (
          <textarea
            className="mt-4 min-h-32 w-full rounded-md border border-slate-300 bg-white p-3 text-slate-900 outline-none focus:ring-2 focus:ring-indigo-300 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            placeholder={current.type === "essay" ? "Write your essay answer" : "Fill in the blank answer"}
            value={answers[current.id]?.answer_text ?? ""}
            onChange={(event) => saveAnswer(current.id, { answer_text: event.target.value })}
          />
        )}
      </section>
    </div>
  );
}
