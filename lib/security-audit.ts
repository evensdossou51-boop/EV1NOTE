import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";

export type SecuritySeverity = "info" | "warning" | "error" | "critical";

interface SecurityAuditInput {
  userId?: string | null;
  eventType: string;
  severity?: SecuritySeverity;
  message: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  path?: string | null;
  method?: string | null;
}

function isMissingAuditTableError(code: string | null | undefined): boolean {
  return code === "42P01";
}

export async function logSecurityEvent(
  input: SecurityAuditInput,
  client?: SupabaseClient
) {
  const supabase = client ?? createAdminClient();
  const { error } = await supabase.from("security_audit_logs").insert({
    user_id: input.userId ?? null,
    event_type: input.eventType,
    severity: input.severity ?? "info",
    message: input.message,
    metadata: input.metadata ?? {},
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    path: input.path ?? null,
    method: input.method ?? null
  });

  if (error && !isMissingAuditTableError(error.code)) {
    throw new Error(`Could not write security audit log: ${error.message}`);
  }
}

