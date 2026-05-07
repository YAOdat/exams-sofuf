-- Optional image URL per question (Supabase Storage public URLs work well).
begin;

alter table public.questions add column if not exists image_url text;

create or replace function public.get_attempt_payload(
  p_attempt_id uuid,
  p_access_token uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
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
        'image_url', q.image_url,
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

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exam-question-images',
  'exam-question-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "exam_question_images_public_read" on storage.objects;

create policy "exam_question_images_public_read"
on storage.objects for select
to public
using (bucket_id = 'exam-question-images');

commit;
