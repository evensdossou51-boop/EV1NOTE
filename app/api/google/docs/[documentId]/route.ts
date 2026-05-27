import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { resolveGoogleApiContext } from "@/lib/google-api-context";

const appendSchema = z.object({
  text: z.string().trim().min(1).max(20000)
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ documentId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_docs_append",
      productName: "Docs"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { documentId } = await context.params;
    const payload = appendSchema.parse(await request.json());
    const response = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}:batchUpdate`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${google.accessToken}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                endOfSegmentLocation: {},
                text: `\n${payload.text}`
              }
            }
          ]
        })
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ result: await response.json() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update Google Doc.";
    return apiError(message, { status: 500 });
  }
}
