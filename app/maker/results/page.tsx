import ResultsGate from "@/components/maker/results-gate";

export default function MakerResultsPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl bg-slate-100 px-4 py-8">
      <h1 className="mb-4 text-2xl font-bold text-slate-900">Taken Exams & Results</h1>
      <ResultsGate />
    </main>
  );
}
