begin;

create extension if not exists pgcrypto;

-- Postgres does not accept `CREATE TYPE IF NOT EXISTS ... AS ENUM` on many versions;
-- create enums only when missing.
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_type t
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'grade_level'
  ) then
    create type public.grade_level as enum ('9a', '10a');
  end if;

  if not exists (
    select 1 from pg_catalog.pg_type t
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'question_type'
  ) then
    create type public.question_type as enum ('mcq', 'essay', 'fill_blank');
  end if;

  if not exists (
    select 1 from pg_catalog.pg_type t
    join pg_catalog.pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'attempt_status'
  ) then
    create type public.attempt_status as enum ('in_progress', 'submitted', 'expired');
  end if;
end $$;

create table if not exists public.exams (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  grade public.grade_level not null,
  time_limit_minutes int not null check (time_limit_minutes between 1 and 300),
  passcode_hash text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete cascade,
  position int not null,
  type public.question_type not null,
  prompt text not null,
  mark numeric(8,2) not null check (mark > 0),
  correct_blank_answers text[] default null,
  created_at timestamptz not null default now(),
  unique (exam_id, position)
);

create table if not exists public.mcq_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  position int not null,
  option_text text not null,
  is_correct boolean not null default false,
  unique (question_id, position)
);

create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams(id) on delete restrict,
  student_full_name text not null,
  student_grade public.grade_level not null,
  access_token uuid not null default gen_random_uuid(),
  status public.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  submitted_at timestamptz,
  auto_score numeric(10,2) not null default 0,
  manual_score numeric(10,2) not null default 0
);

create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete restrict,
  selected_option_id uuid references public.mcq_options(id) on delete restrict,
  answer_text text,
  is_correct boolean,
  awarded_marks numeric(8,2) not null default 0,
  updated_at timestamptz not null default now(),
  unique (attempt_id, question_id)
);

create or replace function public.start_exam_attempt(
  p_exam_id uuid,
  p_passcode text,
  p_student_full_name text,
  p_student_grade public.grade_level
)
returns table (attempt_id uuid, access_token uuid, expires_at timestamptz)
language plpgsql
security definer
as $$
declare
  v_exam public.exams%rowtype;
begin
  select * into v_exam from public.exams where id = p_exam_id and is_published = true;

  if not found then
    raise exception 'Exam unavailable';
  end if;

  if v_exam.grade <> p_student_grade then
    raise exception 'Grade mismatch';
  end if;

  if crypt(p_passcode, v_exam.passcode_hash) <> v_exam.passcode_hash then
    raise exception 'Invalid passcode';
  end if;

  return query
    insert into public.attempts (exam_id, student_full_name, student_grade, expires_at)
    values (v_exam.id, p_student_full_name, p_student_grade, now() + make_interval(mins => v_exam.time_limit_minutes))
    returning id, access_token, expires_at;
end;
$$;

create or replace function public.submit_exam_attempt(
  p_attempt_id uuid,
  p_access_token uuid
)
returns void
language plpgsql
security definer
as $$
begin
  update public.attempts
  set status = 'submitted', submitted_at = now()
  where id = p_attempt_id and access_token = p_access_token and status = 'in_progress';

  if not found then
    raise exception 'Invalid attempt submission';
  end if;
end;
$$;

create or replace function public.upsert_attempt_answer(
  p_attempt_id uuid,
  p_access_token uuid,
  p_question_id uuid,
  p_selected_option_id uuid,
  p_answer_text text
)
returns void
language plpgsql
security definer
as $$
declare
  v_attempt public.attempts%rowtype;
  v_question public.questions%rowtype;
  v_correct boolean;
  v_marks numeric(8,2) := 0;
begin
  select * into v_attempt from public.attempts where id = p_attempt_id and access_token = p_access_token;
  if not found then
    raise exception 'Invalid attempt token';
  end if;

  if v_attempt.status <> 'in_progress' or now() > v_attempt.expires_at then
    raise exception 'Attempt expired or submitted';
  end if;

  select * into v_question from public.questions where id = p_question_id and exam_id = v_attempt.exam_id;
  if not found then
    raise exception 'Question not found in exam';
  end if;

  if v_question.type = 'mcq' then
    select is_correct into v_correct from public.mcq_options where id = p_selected_option_id and question_id = p_question_id;
    if coalesce(v_correct, false) then v_marks := v_question.mark; end if;

    insert into public.attempt_answers (attempt_id, question_id, selected_option_id, answer_text, is_correct, awarded_marks)
    values (p_attempt_id, p_question_id, p_selected_option_id, null, coalesce(v_correct, false), v_marks)
    on conflict (attempt_id, question_id)
    do update set
      selected_option_id = excluded.selected_option_id,
      answer_text = excluded.answer_text,
      is_correct = excluded.is_correct,
      awarded_marks = excluded.awarded_marks,
      updated_at = now();
  elsif v_question.type = 'fill_blank' then
    v_correct := exists (
      select 1 from unnest(v_question.correct_blank_answers) x where lower(trim(x)) = lower(trim(coalesce(p_answer_text,'')))
    );
    if coalesce(v_correct, false) then v_marks := v_question.mark; end if;

    insert into public.attempt_answers (attempt_id, question_id, selected_option_id, answer_text, is_correct, awarded_marks)
    values (p_attempt_id, p_question_id, null, p_answer_text, coalesce(v_correct, false), v_marks)
    on conflict (attempt_id, question_id)
    do update set
      selected_option_id = excluded.selected_option_id,
      answer_text = excluded.answer_text,
      is_correct = excluded.is_correct,
      awarded_marks = excluded.awarded_marks,
      updated_at = now();
  else
    insert into public.attempt_answers (attempt_id, question_id, selected_option_id, answer_text, is_correct, awarded_marks)
    values (p_attempt_id, p_question_id, null, p_answer_text, null, 0)
    on conflict (attempt_id, question_id)
    do update set
      answer_text = excluded.answer_text,
      updated_at = now();
  end if;

  update public.attempts
  set auto_score = coalesce((
    select sum(awarded_marks)
    from public.attempt_answers a
    join public.questions q on q.id = a.question_id
    where a.attempt_id = p_attempt_id and q.type in ('mcq', 'fill_blank')
  ), 0)
  where id = p_attempt_id;
end;
$$;

create or replace function public.get_attempt_payload(
  p_attempt_id uuid,
  p_access_token uuid
)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_attempt public.attempts%rowtype;
  v_exam public.exams%rowtype;
  v_result jsonb;
begin
  select * into v_attempt from public.attempts where id = p_attempt_id and access_token = p_access_token;
  if not found then
    raise exception 'Invalid attempt';
  end if;

  select * into v_exam from public.exams where id = v_attempt.exam_id;

  select jsonb_build_object(
    'attempt_id', v_attempt.id,
    'access_token', v_attempt.access_token,
    'expires_at', v_attempt.expires_at,
    'server_now', now(),
    'exam', jsonb_build_object(
      'id', v_exam.id,
      'title', v_exam.title,
      'description', v_exam.description,
      'grade', v_exam.grade,
      'time_limit_minutes', v_exam.time_limit_minutes
    ),
    'answers', coalesce((
      select jsonb_object_agg(question_id::text, jsonb_strip_nulls(jsonb_build_object(
        'selected_option_id', selected_option_id,
        'answer_text', answer_text
      ))) from public.attempt_answers where attempt_id = v_attempt.id
    ), '{}'::jsonb),
    'questions', (
      select jsonb_agg(jsonb_build_object(
        'id', q.id,
        'type', q.type,
        'prompt', q.prompt,
        'mark', q.mark,
        'position', q.position,
        'mcq_options', case when q.type = 'mcq' then (
          select jsonb_agg(jsonb_build_object(
            'id', o.id,
            'option_text', o.option_text,
            'position', o.position
          ) order by o.position)
          from public.mcq_options o where o.question_id = q.id
        ) else null end
      ) order by q.position)
      from public.questions q
      where q.exam_id = v_attempt.exam_id
    )
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.create_exam_with_questions(payload jsonb)
returns uuid
language plpgsql
security definer
as $$
declare
  v_exam_id uuid;
  q jsonb;
  v_question_id uuid;
  opt jsonb;
  idx int;
begin
  insert into public.exams (title, description, grade, time_limit_minutes, passcode_hash, is_published)
  values (
    payload->>'title',
    coalesce(payload->>'description', ''),
    (payload->>'grade')::public.grade_level,
    (payload->>'timeLimit')::int,
    crypt(payload->>'passcode', gen_salt('bf')),
    true
  )
  returning id into v_exam_id;

  idx := 0;
  for q in select jsonb_array_elements(payload->'questions') loop
    idx := idx + 1;
    insert into public.questions (exam_id, position, type, prompt, mark, correct_blank_answers)
    values (
      v_exam_id,
      idx,
      (q->>'type')::public.question_type,
      q->>'prompt',
      coalesce((q->>'mark')::numeric, 1),
      case when q->>'type' = 'fill_blank' then string_to_array(coalesce(q->>'correct_blanks', ''), ',') else null end
    )
    returning id into v_question_id;

    if q->>'type' = 'mcq' then
      insert into public.mcq_options (question_id, position, option_text, is_correct)
      select
        v_question_id,
        row_number() over (),
        value->>'text',
        coalesce((value->>'is_correct')::boolean, false)
      from jsonb_array_elements(q->'options');
    end if;
  end loop;

  return v_exam_id;
end;
$$;

grant execute on function public.start_exam_attempt(uuid, text, text, public.grade_level) to anon, authenticated;
grant execute on function public.submit_exam_attempt(uuid, uuid) to anon, authenticated;
grant execute on function public.upsert_attempt_answer(uuid, uuid, uuid, uuid, text) to anon, authenticated;
grant execute on function public.get_attempt_payload(uuid, uuid) to anon, authenticated;
grant execute on function public.create_exam_with_questions(jsonb) to anon, authenticated;

commit;
