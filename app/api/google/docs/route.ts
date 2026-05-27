import { NextRequest } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleIntegrationStatusByKey } from "@/lib/google-integrations";
import { apiError, apiSuccess } from "@/lib/api-response";

type GoogleDriveListResponse = {
  files?: Array<{
    id?: string;
    name?: string;
    webViewLink?: string;
    thumbnailLink?: string;
    iconLink?: string;
    modifiedTime?: string;
    owners?: Array<{ displayName?: string; emailAddress?: string }>;
  }>;
  nextPageToken?: string;
};

const createDocSchema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(20000).optional()
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_docs", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const [connection, sessionResult] = await Promise.all([
      getGoogleConnectionState(supabase, user.id),
      supabase.auth.getSession()
    ]);
    const accessToken =
      sessionResult.data.session?.provider_token ??
      (await getStoredGoogleAccessToken(user.id));
    const integration = await getGoogleIntegrationStatusByKey("docs", {
      connected: connection.connected,
      tokenAvailable: Boolean(accessToken),
      accessToken
    });

    if (!integration) {
      return apiError("Integration not found.", { status: 404 });
    }

    if (
      !connection.connected ||
      !accessToken ||
      integration.status === "not_connected" ||
      integration.status === "missing_scopes" ||
      integration.status === "reconnect_required"
    ) {
      return apiSuccess({
        integration,
        status: integration.status,
        message: integration.message,
        docs: []
      });
    }

    const docs: Array<{
      id: string;
      name: string;
      webViewLink: string | null;
      thumbnailLink: string | null;
      iconLink: string | null;
      modifiedTime: string | null;
      owner: string | null;
    }> = [];
    let nextPageToken: string | undefined;

    for (let page = 0; page < 15; page += 1) {
      const url = new URL("https://www.googleapis.com/drive/v3/files");
      url.searchParams.set(
        "q",
        "mimeType='application/vnd.google-apps.document' and trashed=false"
      );
      url.searchParams.set(
        "fields",
        "nextPageToken,files(id,name,webViewLink,thumbnailLink,iconLink,modifiedTime,owners(displayName,emailAddress))"
      );
      url.searchParams.set("orderBy", "modifiedTime desc");
      url.searchParams.set("pageSize", "1000");
      if (nextPageToken) {
        url.searchParams.set("pageToken", nextPageToken);
      }

      const response = await fetch(url.toString(), {
        headers: {
          Authorization: `Bearer ${accessToken}`
        },
        cache: "no-store"
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          return apiError("Google Docs access expired. Reconnect Google to continue.", {
            status: 401,
            needsReconnect: true
          });
        }
        const text = await response.text();
        return apiError(`Could not load Google Docs: ${text}`, { status: 500 });
      }

      const payload = (await response.json()) as GoogleDriveListResponse;
      for (const file of payload.files ?? []) {
        if (!file.id) continue;
        docs.push({
          id: file.id,
          name: file.name?.trim() || "Untitled document",
          webViewLink: file.webViewLink ?? null,
          thumbnailLink: file.thumbnailLink ?? null,
          iconLink: file.iconLink ?? null,
          modifiedTime: file.modifiedTime ?? null,
          owner:
            file.owners?.[0]?.displayName?.trim() ??
            file.owners?.[0]?.emailAddress?.trim() ??
            null
        });
      }

      nextPageToken = payload.nextPageToken;
      if (!nextPageToken) break;
    }

    return apiSuccess({
      integration,
      status: integration.status,
      message: integration.message,
      docs
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Docs integration.";
    return apiError(message, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_docs_create", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const [connection, sessionResult] = await Promise.all([
      getGoogleConnectionState(supabase, user.id),
      supabase.auth.getSession()
    ]);
    const accessToken =
      sessionResult.data.session?.provider_token ??
      (await getStoredGoogleAccessToken(user.id));

    if (!connection.connected || !accessToken) {
      return apiError("Google Docs is not connected. Reconnect in Settings.", {
        status: 400,
        needsReconnect: true
      });
    }

    const payload = createDocSchema.parse(await request.json());
    const createResponse = await fetch("https://docs.googleapis.com/v1/documents", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ title: payload.title })
    });

    if (!createResponse.ok) throw new Error(await createResponse.text());
    const doc = (await createResponse.json()) as { documentId: string; title: string };

    if (payload.body) {
      const updateResponse = await fetch(
        `https://docs.googleapis.com/v1/documents/${encodeURIComponent(doc.documentId)}:batchUpdate`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            requests: [{ insertText: { location: { index: 1 }, text: payload.body } }]
          })
        }
      );
      if (!updateResponse.ok) throw new Error(await updateResponse.text());
    }

    return apiSuccess({ document: doc });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create Google Doc.";
    return apiError(message, { status: 500 });
  }
}
