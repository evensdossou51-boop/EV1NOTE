interface SupabaseErrorShape {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
}

export function isMissingColumnError(
  error: SupabaseErrorShape | null | undefined,
  table: string,
  column: string
) {
  if (!error) return false;
  const haystack = `${error.message ?? ""} ${error.details ?? ""} ${error.hint ?? ""}`.toLowerCase();
  return (
    error.code === "PGRST204" &&
    haystack.includes(table.toLowerCase()) &&
    haystack.includes(column.toLowerCase())
  );
}

