import { NextRequest } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleIntegrationStatusByKey } from "@/lib/google-integrations";
import { apiError, apiSuccess } from "@/lib/api-response";
import { fetchGrantedGoogleScopes } from "@/lib/google-integrations";

type GmailListResponse = {
  messages?: Array<{ id?: string }>;
};

type GmailMessageResponse = {
  id?: string;
  internalDate?: string;
  snippet?: string;
  payload?: {
    headers?: Array<{ name?: string; value?: string }>;
  };
};

const composeSchema = z.object({
  to: z.string().email(),
  cc: z.string().email().nullable().optional(),
  bcc: z.string().email().nullable().optional(),
  subject: z.string().trim().min(1).max(180),
  body: z.string().trim().min(1).max(10000)
});

function readHeader(
  headers: Array<{ name?: string; value?: string }> | undefined,
  key: string
) {
  if (!headers) return null;
  const found = headers.find((header) => header.name?.toLowerCase() === key.toLowerCase());
  return found?.value ?? null;
}

function toBase64Url(input: string) {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function resolveGoogleContext(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_gmail", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) {
    return { errorResponse: auth.response } as const;
  }

  const { supabase, user } = auth;
  const [connection, sessionResult] = await Promise.all([
    getGoogleConnectionState(supabase, user.id),
    supabase.auth.getSession()
  ]);
  const accessToken =
    sessionResult.data.session?.provider_token ??
    (await getStoredGoogleAccessToken(user.id));

  if (!connection.connected) {
    return {
      errorResponse: apiError("Google account is not connected. Reconnect in Settings.", {
        status: 400,
        needsReconnect: true
      })
    } as const;
  }

  if (!accessToken) {
    return {
      errorResponse: apiError("Google access token missing. Reconnect Google in Settings.", {
        status: 400,
        needsReconnect: true
      })
    } as const;
  }

  const integration = await getGoogleIntegrationStatusByKey("gmail", {
    connected: connection.connected,
    tokenAvailable: Boolean(accessToken),
    accessToken
  });

  if (!integration) {
    return {
      errorResponse: apiError("Integration not found.", { status: 404 })
    } as const;
  }

  return { accessToken, integration } as const;
}

export async function GET(request: NextRequest) {
  try {
    const context = await resolveGoogleContext(request);
    if ("errorResponse" in context) return context.errorResponse;
    const { accessToken, integration } = context;

    const listResponse = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=15&labelIds=INBOX",
      {
        headers: {
          Authorization: `Bearer ${accessToken}`
        },
        cache: "no-store"
      }
    );

    if (!listResponse.ok) {
      if (listResponse.status === 401 || listResponse.status === 403) {
        return apiError("Google Gmail access expired. Reconnect Google to continue.", {
          status: 401,
          needsReconnect: true
        });
      }
      const text = await listResponse.text();
      return apiError(`Could not read Gmail inbox: ${text}`, { status: 500 });
    }

    const listJson = (await listResponse.json()) as GmailListResponse;
    const messageIds = (listJson.messages ?? [])
      .map((item) => item.id)
      .filter((value): value is string => Boolean(value));

    const messages = await Promise.all(
      messageIds.map(async (messageId) => {
        const messageResponse = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
            messageId
          )}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject&metadataHeaders=Date`,
          {
            headers: {
              Authorization: `Bearer ${accessToken}`
            },
            cache: "no-store"
          }
        );

        if (!messageResponse.ok) return null;
        const messageJson = (await messageResponse.json()) as GmailMessageResponse;
        const headers = messageJson.payload?.headers;
        const internalDateMs = Number(messageJson.internalDate ?? "0");
        return {
          id: messageJson.id ?? messageId,
          from: readHeader(headers, "From"),
          to: readHeader(headers, "To"),
          subject: readHeader(headers, "Subject") ?? "(No subject)",
          date: readHeader(headers, "Date"),
          receivedAt: Number.isFinite(internalDateMs) ? internalDateMs : 0,
          snippet: messageJson.snippet ?? ""
        };
      })
    );

    return apiSuccess({
      integration,
      status: integration.status,
      message: integration.message,
      messages: messages.filter(Boolean)
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Gmail integration.";
    return apiError(message, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const context = await resolveGoogleContext(request);
    if ("errorResponse" in context) return context.errorResponse;
    const { accessToken } = context;

    const payload = composeSchema.parse(await request.json());

    const grantedScopes = await fetchGrantedGoogleScopes(accessToken);
    const hasSendScope = grantedScopes?.includes("https://www.googleapis.com/auth/gmail.send");
    if (!hasSendScope) {
      return apiError(
        "Missing Gmail send permission. Reconnect Google and approve Gmail send scope.",
        {
          status: 403,
          needsReconnect: true,
          missingScopes: ["https://www.googleapis.com/auth/gmail.send"]
        }
      );
    }

    const emailLines = [
      `To: ${payload.to}`,
      ...(payload.cc ? [`Cc: ${payload.cc}`] : []),
      ...(payload.bcc ? [`Bcc: ${payload.bcc}`] : []),
      "Content-Type: text/plain; charset=UTF-8",
      "MIME-Version: 1.0",
      `Subject: ${payload.subject}`,
      "",
      payload.body
    ];

    const raw = toBase64Url(emailLines.join("\r\n"));

    const sendResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ raw })
    });

    if (!sendResponse.ok) {
      if (sendResponse.status === 401 || sendResponse.status === 403) {
        const errText = await sendResponse.text();
        return apiError(`Gmail send permission issue: ${errText}`, {
          status: 403,
          needsReconnect: true
        });
      }
      const text = await sendResponse.text();
      return apiError(`Could not send email: ${text}`, { status: 500 });
    }

    const sent = (await sendResponse.json()) as { id?: string };
    return apiSuccess({
      sent: true,
      id: sent.id ?? null
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send Gmail message.";
    return apiError(message, { status: 500 });
  }
}
