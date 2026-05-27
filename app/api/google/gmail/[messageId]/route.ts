import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { resolveGoogleApiContext } from "@/lib/google-api-context";

const modifySchema = z.object({
  action: z.enum(["archive", "trash", "mark_read", "mark_unread", "label"]),
  addLabelIds: z.array(z.string().min(1)).max(20).optional(),
  removeLabelIds: z.array(z.string().min(1)).max(20).optional()
});

async function modifyGmailMessage(
  accessToken: string,
  messageId: string,
  body: { addLabelIds?: string[]; removeLabelIds?: string[] }
) {
  const response = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
      messageId
    )}/modify`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    }
  );

  if (!response.ok) {
    throw new Error(await response.text());
  }

  return response.json();
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_gmail_modify",
      productName: "Gmail"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { messageId } = await context.params;
    const payload = modifySchema.parse(await request.json());

    if (payload.action === "trash") {
      const response = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          messageId
        )}/trash`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${google.accessToken}` }
        }
      );
      if (!response.ok) throw new Error(await response.text());
      return apiSuccess({ message: await response.json() });
    }

    const body =
      payload.action === "archive"
        ? { removeLabelIds: ["INBOX"] }
        : payload.action === "mark_read"
          ? { removeLabelIds: ["UNREAD"] }
          : payload.action === "mark_unread"
            ? { addLabelIds: ["UNREAD"] }
            : {
                addLabelIds: payload.addLabelIds ?? [],
                removeLabelIds: payload.removeLabelIds ?? []
              };

    const message = await modifyGmailMessage(google.accessToken, messageId, body);
    return apiSuccess({ message });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not modify Gmail message.";
    return apiError(message, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ messageId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_gmail_delete",
      productName: "Gmail"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { messageId } = await context.params;
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(messageId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${google.accessToken}` }
      }
    );

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete Gmail message.";
    return apiError(message, { status: 500 });
  }
}
