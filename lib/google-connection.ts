export async function getGoogleConnectionState(
  supabase: any,
  userId: string
) {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("google_connected_at,google_account_email")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return {
    connected: Boolean(data?.google_connected_at),
    connectedAt: data?.google_connected_at ?? null,
    googleAccountEmail: data?.google_account_email ?? null
  };
}
