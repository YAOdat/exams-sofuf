import ExamBuilderForm from "@/components/maker/exam-builder-form";

export default function NewExamPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl bg-slate-100 px-4 py-8">
      <h1 className="mb-4 text-2xl font-bold tracking-tight text-slate-900">Create Exam</h1>
      <ExamBuilderForm mode="create" />
    </main>
  );
}
