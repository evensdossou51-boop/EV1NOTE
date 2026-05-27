export type GoogleIntegrationKey =
  | "calendar"
  | "tasks"
  | "gmail"
  | "contacts"
  | "docs"
  | "sheets"
  | "meet";

export type GoogleIntegrationAvailability = "active" | "coming_soon";
export type GoogleIntegrationConnectionStatus =
  | "connected"
  | "not_connected"
  | "missing_scopes"
  | "reconnect_required"
  | "coming_soon";

interface GoogleIntegrationDefinition {
  key: GoogleIntegrationKey;
  label: string;
  endpoint: string;
  availability: GoogleIntegrationAvailability;
  requiredScopes: string[];
}

export interface GoogleIntegrationStatus {
  key: GoogleIntegrationKey;
  label: string;
  endpoint: string;
  availability: GoogleIntegrationAvailability;
  status: GoogleIntegrationConnectionStatus;
  connected: boolean;
  tokenAvailable: boolean;
  requiredScopes: string[];
  grantedScopes: string[];
  missingScopes: string[];
  needsReconnect: boolean;
  message: string;
}

const GOOGLE_INTEGRATIONS: GoogleIntegrationDefinition[] = [
  {
    key: "calendar",
    label: "Google Calendar",
    endpoint: "/api/google/calendars",
    availability: "active",
    requiredScopes: [
      "https://www.googleapis.com/auth/calendar",
      "https://www.googleapis.com/auth/calendar.calendarlist.readonly"
    ]
  },
  {
    key: "tasks",
    label: "Google Tasks",
    endpoint: "/api/google-tasklists",
    availability: "active",
    requiredScopes: ["https://www.googleapis.com/auth/tasks"]
  },
  {
    key: "gmail",
    label: "Gmail",
    endpoint: "/api/google/gmail",
    availability: "active",
    requiredScopes: [
      "https://www.googleapis.com/auth/gmail.readonly",
      "https://www.googleapis.com/auth/gmail.send"
    ]
  },
  {
    key: "contacts",
    label: "Google Contacts",
    endpoint: "/api/google/contacts",
    availability: "active",
    requiredScopes: ["https://www.googleapis.com/auth/contacts.readonly"]
  },
  {
    key: "docs",
    label: "Google Docs",
    endpoint: "/api/google/docs",
    availability: "active",
    requiredScopes: [
      "https://www.googleapis.com/auth/documents",
      "https://www.googleapis.com/auth/drive.readonly"
    ]
  },
  {
    key: "sheets",
    label: "Google Sheets",
    endpoint: "/api/google/sheets",
    availability: "active",
    requiredScopes: [
      "https://www.googleapis.com/auth/spreadsheets",
      "https://www.googleapis.com/auth/drive.readonly"
    ]
  },
  {
    key: "meet",
    label: "Google Meet",
    endpoint: "/api/google/meet",
    availability: "active",
    requiredScopes: ["https://www.googleapis.com/auth/calendar"]
  }
];

const GOOGLE_INTEGRATION_BY_KEY = new Map(
  GOOGLE_INTEGRATIONS.map((integration) => [integration.key, integration])
);

function normalizeScopes(raw: string | null | undefined) {
  if (!raw) return [];
  return raw
    .split(/\s+/)
    .map((scope) => scope.trim())
    .filter(Boolean);
}

function hasScope(grantedScopes: string[], requiredScope: string) {
  return grantedScopes.includes(requiredScope);
}

function computeIntegrationStatus(
  integration: GoogleIntegrationDefinition,
  context: {
    connected: boolean;
    tokenAvailable: boolean;
    grantedScopes: string[] | null;
  }
): GoogleIntegrationStatus {
  const grantedScopes = context.grantedScopes ?? [];
  const missingScopes = integration.requiredScopes.filter(
    (scope) => !hasScope(grantedScopes, scope)
  );

  if (!context.connected) {
    return {
      ...integration,
      status: "not_connected",
      connected: false,
      tokenAvailable: context.tokenAvailable,
      grantedScopes,
      missingScopes: integration.requiredScopes,
      needsReconnect: false,
      message: "Google account is not connected yet."
    };
  }

  if (!context.tokenAvailable) {
    return {
      ...integration,
      status: "reconnect_required",
      connected: true,
      tokenAvailable: false,
      grantedScopes,
      missingScopes: integration.requiredScopes,
      needsReconnect: true,
      message: "Google access token is missing. Reconnect Google in Settings."
    };
  }

  if (context.grantedScopes && missingScopes.length > 0) {
    return {
      ...integration,
      status: "missing_scopes",
      connected: true,
      tokenAvailable: true,
      grantedScopes,
      missingScopes,
      needsReconnect: false,
      message: "Additional Google permissions are required for this integration."
    };
  }

  if (integration.availability === "coming_soon") {
    return {
      ...integration,
      status: "coming_soon",
      connected: true,
      tokenAvailable: true,
      grantedScopes,
      missingScopes: [],
      needsReconnect: false,
      message: "Integration wiring is ready. Feature rollout is coming soon."
    };
  }

  return {
    ...integration,
    status: "connected",
    connected: true,
    tokenAvailable: true,
    grantedScopes,
    missingScopes: [],
    needsReconnect: false,
    message: context.grantedScopes
      ? "Connected and ready."
      : "Connected and ready. Scope verification is temporarily unavailable."
  };
}

export async function fetchGrantedGoogleScopes(accessToken: string) {
  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
      { cache: "no-store" }
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as { scope?: string };
    return normalizeScopes(payload.scope);
  } catch {
    return null;
  }
}

export async function buildGoogleIntegrationStatuses(context: {
  connected: boolean;
  tokenAvailable: boolean;
  accessToken: string | null;
}) {
  const grantedScopes =
    context.tokenAvailable && context.accessToken
      ? await fetchGrantedGoogleScopes(context.accessToken)
      : null;

  return GOOGLE_INTEGRATIONS.map((integration) =>
    computeIntegrationStatus(integration, {
      connected: context.connected,
      tokenAvailable: context.tokenAvailable,
      grantedScopes
    })
  );
}

export async function getGoogleIntegrationStatusByKey(
  key: GoogleIntegrationKey,
  context: {
    connected: boolean;
    tokenAvailable: boolean;
    accessToken: string | null;
  }
) {
  const integration = GOOGLE_INTEGRATION_BY_KEY.get(key);
  if (!integration) return null;

  const statuses = await buildGoogleIntegrationStatuses(context);
  return statuses.find((status) => status.key === key) ?? null;
}

export function listGoogleIntegrationDefinitions() {
  return [...GOOGLE_INTEGRATIONS];
}
