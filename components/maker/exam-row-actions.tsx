"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ExamRowActions({ examId }: { examId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function deleteExam() {
    if (
      !confirm(
        "Permanently delete this exam and all student attempts/scores tied to it? This cannot be undone.",
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/maker/exams/${examId}`, { method: "DELETE" });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        alert(body.error ?? "Delete failed");
        return;
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      <Link
        className="rounded-md border border-slate-400 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50"
        href={`/maker/exams/${examId}/edit`}
      >
        Edit
      </Link>
      <button
        type="button"
        className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-sm font-medium text-rose-800 shadow-sm hover:bg-rose-50 disabled:opacity-50"
        disabled={busy}
        onClick={deleteExam}
      >
        Delete
      </button>
    </div>
  );
}
