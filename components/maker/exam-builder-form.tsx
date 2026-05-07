"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MakerDraftQuestion } from "@/lib/exam-maker-payload";
import { cloneMakerOptions, MAKER_EMPTY_QUESTION } from "@/lib/maker-draft-default";
import type { GradeLevel, QuestionType } from "@/lib/types";

/** Stable identity for React keys (never derive keys from editable text). */
type QuestionRow = MakerDraftQuestion & { _draftId: string };

function newDraftId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `d-${Math.random().toString(36).slice(2)}`;
}

function toRows(questions: MakerDraftQuestion[]): QuestionRow[] {
  return questions.map((question) => ({ ...question, _draftId: newDraftId() }));
}

function toPayload(rows: QuestionRow[]): MakerDraftQuestion[] {
  return rows.map((row) => {
    const { _draftId, ...rest } = row;
    void _draftId;
    return rest;
  });
}

const CONTROL =
  "w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-900 placeholder:text-slate-500 outline-none shadow-sm focus:border-indigo-500 focus:ring-2 focus:ring-indigo-400 disabled:opacity-60";

type Props =
  | { mode: "create" }
  | {
      mode: "edit";
      examId: string;
      initialTitle: string;
      initialDescription: string;
      initialGrade: GradeLevel;
      initialTimeLimit: number;
      initialIsPublished: boolean;
      initialQuestions: MakerDraftQuestion[];
      canEditQuestions: boolean;
    };

export default function ExamBuilderForm(props: Props) {
  const router = useRouter();
  const isEdit = props.mode === "edit";

  const [title, setTitle] = useState(isEdit ? props.initialTitle : "");
  const [description, setDescription] = useState(isEdit ? props.initialDescription : "");
  const [grade, setGrade] = useState<GradeLevel>(isEdit ? props.initialGrade : "9a");
  const [timeLimit, setTimeLimit] = useState(isEdit ? props.initialTimeLimit : 60);
  const [passcode, setPasscode] = useState("");
  const [isPublished, setIsPublished] = useState(isEdit ? props.initialIsPublished : true);
  const [questions, setQuestions] = useState<QuestionRow[]>(() =>
    isEdit ? toRows(props.initialQuestions) : toRows([{ ...MAKER_EMPTY_QUESTION }]),
  );
  const [message, setMessage] = useState("");
  const [busyUploadIdx, setBusyUploadIdx] = useState<number | null>(null);

  async function submitExam() {
    setMessage("");

    if (!isEdit && passcode.trim().length < 3) {
      setMessage("Set a passcode (at least 3 characters).");
      return;
    }

    const baseBody = {
      title: title.trim(),
      description,
      grade,
      timeLimit,
    };

    if (isEdit) {
      const body = {
        ...baseBody,
        passcode: passcode.trim(),
        isPublished,
        ...(props.canEditQuestions ? { questions: toPayload(questions) } : {}),
      };

      const response = await fetch(`/api/maker/exams/${props.examId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const parsed = (await response.json()) as { error?: string };

      if (!response.ok) {
        setMessage(parsed.error ?? "Failed to update exam");
        return;
      }

      router.push("/maker");
      router.refresh();
      return;
    }

    const response = await fetch("/api/maker/exams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...baseBody,
        passcode: passcode.trim(),
        questions: toPayload(questions),
      }),
    });

    const parsed = (await response.json()) as { error?: string; examId?: string };

    if (!response.ok) {
      setMessage(parsed.error ?? "Failed to create exam");
      return;
    }

    router.push("/maker");
    router.refresh();
  }

  const canEditQuestions = !isEdit || props.canEditQuestions;

  async function uploadQuestionImage(questionIndex: number, fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) {
      return;
    }
    setMessage("");
    setBusyUploadIdx(questionIndex);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/maker/upload-question-image", {
        method: "POST",
        body: formData,
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok) {
        setMessage(body.error ?? "Upload failed");
        return;
      }
      if (!body.url) {
        setMessage("Upload succeeded but no URL returned");
        return;
      }
      setQuestions((prev) => {
        const next = [...prev];
        next[questionIndex] = { ...next[questionIndex], imageUrl: body.url ?? "" };
        return next;
      });
    } finally {
      setBusyUploadIdx(null);
    }
  }

  function clearQuestionImage(questionIndex: number) {
    setQuestions((prev) => {
      const next = [...prev];
      next[questionIndex] = { ...next[questionIndex], imageUrl: "" };
      return next;
    });
  }

  return (
    <div className="space-y-6 rounded-xl border border-slate-300 bg-white p-6 shadow-sm">
      <section className="rounded-lg bg-slate-50 p-4 ring-1 ring-slate-200">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-800">Exam details</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <input
            className={CONTROL}
            placeholder="Exam title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className={CONTROL}
            placeholder={isEdit ? "New passcode (leave blank to keep current)" : "Passcode"}
            type="password"
            autoComplete="new-password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
          />
          <textarea
            className={`${CONTROL} min-h-[88px] md:col-span-2`}
            placeholder="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <select className={CONTROL} value={grade} onChange={(e) => setGrade(e.target.value as GradeLevel)}>
            <option value="9a">9A</option>
            <option value="10a">10A</option>
          </select>
          <input
            className={CONTROL}
            type="number"
            min={1}
            value={timeLimit}
            onChange={(e) => setTimeLimit(Number(e.target.value))}
            placeholder="Time limit (minutes)"
            aria-label="Time limit in minutes"
          />
          {isEdit && (
            <label className="flex cursor-pointer items-center gap-3 md:col-span-2">
              <input
                type="checkbox"
                className="size-4 rounded border-slate-500 text-indigo-600 focus:ring-indigo-500"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
              />
              <span className="text-sm font-medium text-slate-800">
                Published (show in student exam list)
              </span>
            </label>
          )}
        </div>
      </section>

      {props.mode === "edit" && !props.canEditQuestions ? (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-4 ring-1 ring-amber-200">
          <h3 className="text-base font-semibold text-slate-900">Questions</h3>
          <p className="mt-1 text-sm text-amber-900">
            Someone has started this exam, so questions cannot be edited. You can change title, description, grade,
            time limit, visibility, or passcode above.
          </p>
          <ol className="mt-4 list-decimal space-y-4 pl-5">
            {questions.map((question, index) => (
              <li key={question._draftId} className="text-slate-900">
                <p className="font-medium">
                  Q{index + 1}. {question.prompt}{" "}
                  <span className="font-normal text-slate-600">
                    ({question.type}, {question.mark} marks)
                  </span>
                </p>
                {question.type === "mcq" && (
                  <ul className="mt-2 ml-4 list-disc text-sm text-slate-700">
                    {question.options
                      .filter((option) => option.text.trim())
                      .map((option, optIndex) => (
                        <li key={optIndex}>
                          {option.text}
                          {option.is_correct ? " ✓" : ""}
                        </li>
                      ))}
                  </ul>
                )}
                {question.type === "fill_blank" && question.correct_blanks.trim() !== "" && (
                  <p className="mt-2 text-sm text-slate-600">Accepted answers: {question.correct_blanks}</p>
                )}
                {question.imageUrl.trim() !== "" && (
                  <div className="mt-3 max-w-lg">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={question.imageUrl}
                      alt=""
                      className="max-h-56 max-w-full rounded-md border border-slate-200 object-contain"
                    />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : (
        questions.map((question, index) => (
          <div
            key={question._draftId}
            className="space-y-3 rounded-lg border border-slate-300 bg-white p-4 shadow-sm ring-1 ring-slate-200"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">Question {index + 1}</h3>
              <button
                type="button"
                className={`rounded-md px-2 py-1 text-sm font-medium text-rose-700 underline decoration-rose-400 underline-offset-2 hover:bg-rose-50 hover:no-underline disabled:opacity-40`}
                onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== index))}
                disabled={questions.length <= 1}
              >
                Remove
              </button>
            </div>
            <input
              className={CONTROL}
              placeholder="Prompt"
              value={question.prompt}
              onChange={(e) => {
                const next = [...questions];
                next[index].prompt = e.target.value;
                setQuestions(next);
              }}
            />
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                Illustration (optional)
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  className={`${CONTROL} max-w-[220px]`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={busyUploadIdx !== null}
                  onChange={(e) => {
                    void uploadQuestionImage(index, e.target.files);
                    e.target.value = "";
                  }}
                />
                {busyUploadIdx === index && (
                  <span className="self-center text-sm text-slate-600">Uploading…</span>
                )}
              </div>
              <input
                className={`${CONTROL} mt-2`}
                placeholder="Or paste image URL (optional)"
                value={question.imageUrl}
                onChange={(e) => {
                  const next = [...questions];
                  next[index].imageUrl = e.target.value;
                  setQuestions(next);
                }}
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {question.imageUrl.trim() !== "" && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={question.imageUrl.trim()}
                      alt=""
                      className="max-h-36 max-w-full rounded border border-slate-200 bg-white object-contain"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <button
                      type="button"
                      className="text-sm font-medium text-rose-700 underline underline-offset-2 hover:no-underline"
                      onClick={() => clearQuestionImage(index)}
                    >
                      Remove image
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <select
                className={CONTROL}
                value={question.type}
                onChange={(e) => {
                  const next = [...questions];
                  next[index].type = e.target.value as QuestionType;
                  setQuestions(next);
                }}
              >
                <option value="mcq">MCQ</option>
                <option value="essay">Essay</option>
                <option value="fill_blank">Fill Blank</option>
              </select>
              <input
                className={CONTROL}
                type="number"
                min={1}
                value={question.mark}
                onChange={(e) => {
                  const next = [...questions];
                  next[index].mark = Number(e.target.value);
                  setQuestions(next);
                }}
              />
            </div>

            {question.type === "mcq" && (
              <div className="space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Answer choices</p>
                <div className="space-y-2">
                  {question.options.map((option, optionIndex) => (
                    <div key={`${question._draftId}-opt-${optionIndex}`} className="flex flex-wrap items-center gap-2">
                      <input
                        className={`${CONTROL} min-w-[12rem] flex-1`}
                        placeholder={`Option ${optionIndex + 1}`}
                        value={option.text}
                        onChange={(e) => {
                          const next = [...questions];
                          next[index].options[optionIndex].text = e.target.value;
                          setQuestions(next);
                        }}
                      />
                      <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-slate-500 text-indigo-600 focus:ring-indigo-500"
                          checked={option.is_correct}
                          onChange={(e) => {
                            const next = [...questions];
                            next[index].options[optionIndex].is_correct = e.target.checked;
                            setQuestions(next);
                          }}
                        />
                        Correct
                      </label>
                      {question.options.length > 2 && (
                        <button
                          type="button"
                          className="shrink-0 text-sm font-medium text-rose-700 hover:underline"
                          onClick={() => {
                            const next = [...questions];
                            next[index].options = next[index].options.filter((_, optI) => optI !== optionIndex);
                            setQuestions(next);
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="rounded-md border border-slate-400 bg-white px-3 py-1.5 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50"
                  onClick={() => {
                    const next = [...questions];
                    next[index].options = [...next[index].options, { text: "", is_correct: false }];
                    setQuestions(next);
                  }}
                >
                  Add option
                </button>
              </div>
            )}

            {question.type === "fill_blank" && (
              <input
                className={CONTROL}
                placeholder="Accepted answers (comma separated)"
                value={question.correct_blanks}
                onChange={(e) => {
                  const next = [...questions];
                  next[index].correct_blanks = e.target.value;
                  setQuestions(next);
                }}
              />
            )}
          </div>
        ))
      )}

      {canEditQuestions && (
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            onClick={() =>
              setQuestions((prev) => [
                ...prev,
                {
                  ...MAKER_EMPTY_QUESTION,
                  options: cloneMakerOptions(MAKER_EMPTY_QUESTION.options),
                  _draftId: newDraftId(),
                },
              ])
            }
          >
            Add Question
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-400 focus:ring-offset-2"
          onClick={submitExam}
        >
          {isEdit ? "Save changes" : "Save exam"}
        </button>
        <button
          type="button"
          className="rounded-md border border-slate-400 bg-white px-4 py-2 text-sm font-medium text-slate-900 shadow-sm hover:bg-slate-50"
          onClick={() => router.push("/maker")}
        >
          Cancel
        </button>
      </div>

      {message !== "" && (
        <p className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900">
          {message}
        </p>
      )}
    </div>
  );
}
