import { NextResponse } from "next/server";

export interface ApiEnvelope<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
  needsReconnect?: boolean;
  missingScopes?: string[];
}

export function apiSuccess<T>(data: T, init?: ResponseInit) {
  return NextResponse.json<ApiEnvelope<T>>(
    {
      ok: true,
      data,
      error: null
    },
    init
  );
}

export function apiError(
  error: string,
  options?: {
    status?: number;
    needsReconnect?: boolean;
    missingScopes?: string[];
  }
) {
  return NextResponse.json<ApiEnvelope<null>>(
    {
      ok: false,
      data: null,
      error,
      needsReconnect: options?.needsReconnect ?? false,
      missingScopes: options?.missingScopes ?? []
    },
    { status: options?.status ?? 400 }
  );
}
