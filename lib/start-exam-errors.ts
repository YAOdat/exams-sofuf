/**
 * PostgREST often puts the useful Postgres exception text in `details`
 * while `message` stays generic ("ERROR…"). Combine fields for detection.
 */
export function postgrestErrorSearchText(error: {
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
}): string {
  return [error.message, error.details, error.hint, error.code]
    .filter((part): part is string => typeof part === "string" && part.length > 0)
    .join("\n")
    .toLowerCase();
}

/** Maps Supabase RPC / Postgres errors to a stable `?error=` query code. */
export function mapRpcErrorToStartQueryParam(error: {
  message?: string | null;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
}): string {
  const blob = postgrestErrorSearchText(error);
  const code = (error.code ?? "").toUpperCase();

  if (blob.includes("invalid passcode")) {
    return "invalid-passcode";
  }
  if (blob.includes("grade mismatch")) {
    return "grade-mismatch";
  }
  if (blob.includes("exam unavailable")) {
    return "exam-unavailable";
  }

  if (
    blob.includes("invalid input syntax for type uuid") ||
    blob.includes("invalid uuid") ||
    code === "22P02"
  ) {
    return "invalid-exam-id";
  }

  if (
    code === "42883" ||
    code === "42P01" ||
    blob.includes("permission denied") ||
    blob.includes("does not exist") ||
    blob.includes("pgrst202") ||
    blob.includes("could not find the function")
  ) {
    return "exam-setup-error";
  }

  if (blob.includes("jwt") || blob.includes("invalid api key") || blob.includes("api key")) {
    return "misconfigured-env";
  }

  return "start-failed";
}
