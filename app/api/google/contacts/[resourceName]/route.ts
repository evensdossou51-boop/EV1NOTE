import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { resolveGoogleApiContext } from "@/lib/google-api-context";

const contactSchema = z.object({
  displayName: z.string().trim().min(1).max(200).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().trim().min(3).max(40).nullable().optional(),
  etag: z.string().optional()
});

function contactBody(payload: z.infer<typeof contactSchema>) {
  const body: Record<string, unknown> = {};
  if (payload.etag) body.etag = payload.etag;
  if (payload.displayName) {
    body.names = [{ displayName: payload.displayName }];
  }
  if (payload.email) {
    body.emailAddresses = [{ value: payload.email }];
  }
  if (payload.phone) {
    body.phoneNumbers = [{ value: payload.phone }];
  }
  return body;
}

function decodeResourceName(value: string) {
  return decodeURIComponent(value).replace(/^people_/, "people/");
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ resourceName: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_contact_update",
      productName: "Contacts"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { resourceName } = await context.params;
    const payload = contactSchema.parse(await request.json());
    const updateFields = [
      payload.displayName ? "names" : null,
      payload.email ? "emailAddresses" : null,
      payload.phone ? "phoneNumbers" : null
    ]
      .filter(Boolean)
      .join(",");

    if (!updateFields) {
      return apiError("No contact fields provided.", { status: 400 });
    }

    const url = new URL(
      `https://people.googleapis.com/v1/${decodeResourceName(resourceName)}:updateContact`
    );
    url.searchParams.set("updatePersonFields", updateFields);

    const response = await fetch(url.toString(), {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${google.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(contactBody(payload))
    });

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ contact: await response.json() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update Google Contact.";
    return apiError(message, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ resourceName: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_contact_delete",
      productName: "Contacts"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { resourceName } = await context.params;
    const response = await fetch(
      `https://people.googleapis.com/v1/${decodeResourceName(resourceName)}:deleteContact`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${google.accessToken}` }
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete Google Contact.";
    return apiError(message, { status: 500 });
  }
}
