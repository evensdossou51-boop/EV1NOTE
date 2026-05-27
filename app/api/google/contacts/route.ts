import { NextRequest } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleIntegrationStatusByKey } from "@/lib/google-integrations";
import { apiError, apiSuccess } from "@/lib/api-response";

type GooglePeopleConnectionsResponse = {
  connections?: Array<{
    resourceName?: string;
    names?: Array<{ displayName?: string }>;
    emailAddresses?: Array<{ value?: string }>;
    phoneNumbers?: Array<{ value?: string }>;
  }>;
  nextPageToken?: string;
};

const createContactSchema = z.object({
  displayName: z.string().trim().min(1).max(200),
  email: z.string().email().nullable().optional(),
  phone: z.string().trim().min(3).max(40).nullable().optional()
});

function createContactBody(payload: z.infer<typeof createContactSchema>) {
  return {
    names: [{ displayName: payload.displayName }],
    emailAddresses: payload.email ? [{ value: payload.email }] : undefined,
    phoneNumbers: payload.phone ? [{ value: payload.phone }] : undefined
  };
}

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_contacts", maxRequests: 60, windowSeconds: 60 }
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
    const integration = await getGoogleIntegrationStatusByKey("contacts", {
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
        contacts: []
      });
    }

    const contacts: Array<{
      id: string;
      displayName: string;
      email: string | null;
      phone: string | null;
    }> = [];
    const seen = new Set<string>();
    let nextPageToken: string | undefined;

    // Pull all available pages with a safe cap to prevent long-running requests.
    for (let page = 0; page < 15; page += 1) {
      const url = new URL("https://people.googleapis.com/v1/people/me/connections");
      url.searchParams.set("personFields", "names,emailAddresses,phoneNumbers");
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
          return apiError("Google Contacts access expired. Reconnect Google to continue.", {
            status: 401,
            needsReconnect: true
          });
        }
        const text = await response.text();
        return apiError(`Could not load Google Contacts: ${text}`, { status: 500 });
      }

      const payload = (await response.json()) as GooglePeopleConnectionsResponse;
      for (const person of payload.connections ?? []) {
        const id = person.resourceName ?? `${person.names?.[0]?.displayName ?? "contact"}-${contacts.length}`;
        if (seen.has(id)) continue;
        seen.add(id);

        const displayName = person.names?.[0]?.displayName?.trim() || "Unnamed contact";
        const email = person.emailAddresses?.[0]?.value?.trim() ?? null;
        const phone = person.phoneNumbers?.[0]?.value?.trim() ?? null;
        contacts.push({
          id,
          displayName,
          email,
          phone
        });
      }

      nextPageToken = payload.nextPageToken;
      if (!nextPageToken) break;
    }

    contacts.sort((a, b) => a.displayName.localeCompare(b.displayName));

    return apiSuccess({
      integration,
      status: integration.status,
      message: integration.message,
      contacts
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Contacts integration.";
    return apiError(message, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_contact_create", maxRequests: 30, windowSeconds: 60 }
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
      return apiError("Google Contacts is not connected. Reconnect in Settings.", {
        status: 400,
        needsReconnect: true
      });
    }

    const payload = createContactSchema.parse(await request.json());
    const response = await fetch("https://people.googleapis.com/v1/people:createContact", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(createContactBody(payload))
    });

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ contact: await response.json() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create Google Contact.";
    return apiError(message, { status: 500 });
  }
}
