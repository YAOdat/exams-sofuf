import type { SupabaseClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";

/**
 * Verify passcode against stored hash. Tries bcrypt (Node, exam maker API) first,
 * then Postgres `crypt()` via RPC for hashes created with pgcrypto in SQL.
 */
export async function verifyExamPasscode(
  supabase: SupabaseClient,
  plainPasscode: string,
  storedHash: string,
): Promise<boolean> {
  const hash = storedHash.trim();
  if (!hash) {
    return false;
  }

  if (await bcrypt.compare(plainPasscode, hash)) {
    return true;
  }

  const { data, error } = await supabase.rpc("passcode_equals_pg", {
    p_pass: plainPasscode,
    p_hash: hash,
  });

  if (error || data == null) {
    return false;
  }

  return data === true;
}
