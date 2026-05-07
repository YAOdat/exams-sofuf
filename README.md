# Sofuf Exams (Next.js + Supabase)

Exam platform with:
- Student exam access without registration (full name + grade + passcode)
- Timed exam runtime with MCQ, essay, and fill-blank question types
- Exam maker flow creates exams via the Next.js API (direct inserts; no Postgres RPC needed for saving)
- Supabase Postgres schema + RPC helpers for timed attempts and grading

## Stack
- Next.js (App Router, TypeScript)
- Tailwind CSS
- Supabase (Postgres + RPC)

## 1) Environment
Copy `.env.local.example` to `.env.local` and fill values:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (**required** for reliable behaviour: exam list, starting an exam, verifying passcodes vs SQL `crypt()`, and inserting attempts)

## 2) Database Setup
Run the SQL migration in Supabase SQL editor:

- `supabase/migrations/001_exams_schema.sql`

This creates:

- Tables: `exams`, `questions`, `mcq_options`, `attempts`, `attempt_answers`
- RPCs still used by the app at runtime: `start_exam_attempt`, `get_attempt_payload`, `upsert_attempt_answer`, `submit_exam_attempt`
- `create_exam_with_questions` is optional legacy SQL; **`/api/maker/exams` inserts rows directly** so you avoid PostgREST “function not in schema cache” errors if that RPC was never deployed.

Also run `supabase/migrations/004_passcode_equals_pg.sql` so passcodes created with Postgres `crypt()` can be checked if `bcrypt` in Node does not match.

Optional: run `supabase/migrations/002_reload_postgrest_schema.sql` in the SQL editor after changing functions so PostgREST picks them up (`NOTIFY pgrst, 'reload schema'`).

Students submit the **Start Exam** form with **POST** to `/exam/start` (never in the query string), so special characters in passcodes stay intact.

## 3) Run
```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Routes
- `/` student start form
- `/exam/start` (POST) verifies passcode and creates the attempt row
- `/exam/[attemptId]?token=...` exam runtime
- `/maker` exam list
- `/maker/exams/new` exam builder

## Anti-cheat notes
The exam runtime blocks copy/cut/paste, right-click context menu, drag start, and common shortcuts (best effort). Screenshot prevention in browsers is not fully enforceable; this implementation uses deterrence but cannot guarantee blocking OS-level capture.
