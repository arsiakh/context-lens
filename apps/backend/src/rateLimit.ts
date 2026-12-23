import type { SupabaseClient } from "@supabase/supabase-js";

// The caller's verified JWT scopes the transaction. No service-role key is needed.
export async function limitAnalyzeRequest(client: SupabaseClient) {
  const { data, error } = await client.rpc("reserve_analysis");
  if (error || !Number.isInteger(data) || data < 0) {
    throw new Error("Analysis quota unavailable");
  }
  return data === 0 ? { success: true } : { success: false, retryAfterSeconds: data as number };
}
