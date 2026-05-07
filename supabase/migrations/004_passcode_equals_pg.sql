-- Fallback passcode check using pgcrypto (matches hashes created by SQL crypt()).
begin;

create or replace function public.passcode_equals_pg(p_pass text, p_hash text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select crypt(p_pass, p_hash) = p_hash;
$$;

-- Do not grant to anon: that would expose a passcode oracle on the public PostgREST API.
-- Call only from the Next.js server using the service role key.
revoke all on function public.passcode_equals_pg(text, text) from public;
grant execute on function public.passcode_equals_pg(text, text) to service_role;

commit;
