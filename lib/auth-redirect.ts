"use client";

function getLocalAuthOrigin() {
  if (typeof window === "undefined") return "";

  const url = new URL(window.location.origin);
  if (url.hostname === "127.0.0.1") {
    url.hostname = "localhost";
  }

  return url.origin;
}

export function getAuthCallbackUrl(nextPath: string) {
  const origin = getLocalAuthOrigin();
  if (!origin) return undefined;

  return `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
}

export function getGoogleLinkCallbackUrl() {
  const origin = getLocalAuthOrigin();
  if (!origin) return undefined;

  return `${origin}/auth/google-link/callback`;
}
