"use client";

import { useState } from "react";

type Attempt = {
  id: string;
  studentName: string;
  status: string;
  submittedAt: string | null;
  examTitle: string;
  examGrade: string;
  scoreOutOf20: number;
};

type ExamSummary = {
  examId: string;
  examTitle: string;
  grade: string;
  attempts: number;
  averageOutOf20: number;
};

type ApiPayload = {
  attempts: Attempt[];
  overallAverageOutOf20: number;
  totalAttempts: number;
  examSummaries: ExamSummary[];
};

function formatDate(iso: string | null) {
  if (!iso) return "-";
  const date = new Date(iso);
  return date.toLocaleString();
}

export default function ResultsGate() {
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [payload, setPayload] = useState<ApiPayload | null>(null);

  async function unlock() {
    if (password !== "911") {
      setError("Wrong password");
      return;
    }

    setError("");
    setUnlocked(true);
    setLoading(true);

    const response = await fetch("/api/maker/results");
    const body = (await response.json()) as ApiPayload & { error?: string };

    if (!response.ok) {
      setError(body.error ?? "Could not load results");
      setLoading(false);
      return;
    }

    setPayload(body);
    setLoading(false);
  }

  if (!unlocked) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-slate-900">Results lock</h2>
        <p className="mt-1 text-sm text-slate-600">Enter the frontend password to view taken exams.</p>
        <input
          type="password"
          className="mt-4 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button
          type="button"
          className="mt-3 w-full rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          onClick={unlock}
        >
          Unlock
        </button>
        {error && <p className="mt-2 text-sm font-medium text-rose-700">{error}</p>}
      </div>
    );
  }

  if (loading || !payload) {
    return <p className="text-sm text-slate-600">Loading results...</p>;
  }

  return (
    <div className="space-y-5">
      <section className="grid gap-3 sm:grid-cols-2">
        <article className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-500">Total attempts</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{payload.totalAttempts}</p>
        </article>
        <article className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
          <p className="text-xs uppercase tracking-wide text-slate-500">Overall average</p>
          <p className="mt-1 text-2xl font-bold text-indigo-700">{payload.overallAverageOutOf20} / 20</p>
        </article>
      </section>

      <section className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900">Average by exam</h3>
        <div className="mt-3 space-y-2">
          {payload.examSummaries.length === 0 && <p className="text-sm text-slate-600">No submissions yet.</p>}
          {payload.examSummaries.map((summary) => (
            <div key={summary.examId} className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">{summary.examTitle}</p>
              <p className="text-sm text-slate-600">
                Grade {summary.grade} · {summary.attempts} attempts · Average {summary.averageOutOf20} / 20
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm">
        <h3 className="text-lg font-semibold text-slate-900">Taken exams</h3>
        <div className="mt-3 space-y-2">
          {payload.attempts.length === 0 && <p className="text-sm text-slate-600">No taken exams yet.</p>}
          {payload.attempts.map((attempt) => (
            <article key={attempt.id} className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="font-semibold text-slate-900">{attempt.studentName}</p>
              <p className="text-sm text-slate-700">{attempt.examTitle} (Grade {attempt.examGrade})</p>
              <p className="text-sm text-slate-600">
                Score: {attempt.scoreOutOf20} / 20 · Status: {attempt.status} · Submitted: {formatDate(attempt.submittedAt)}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
