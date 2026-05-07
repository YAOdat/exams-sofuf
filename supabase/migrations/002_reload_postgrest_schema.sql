-- After creating or replacing Postgres functions exposed to PostgREST, reload the schema cache:
NOTIFY pgrst, 'reload schema';
