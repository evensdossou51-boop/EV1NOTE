import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { resolveGoogleApiContext } from "@/lib/google-api-context";

const valuesSchema = z.object({
  range: z.string().trim().min(1).max(500),
  values: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))).min(1),
  valueInputOption: z.enum(["RAW", "USER_ENTERED"]).default("USER_ENTERED")
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ spreadsheetId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_sheets_append",
      productName: "Sheets"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { spreadsheetId } = await context.params;
    const payload = valuesSchema.parse(await request.json());
    const url = new URL(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(payload.range)}:append`
    );
    url.searchParams.set("valueInputOption", payload.valueInputOption);
    url.searchParams.set("insertDataOption", "INSERT_ROWS");

    const response = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${google.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ values: payload.values })
    });

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ result: await response.json() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not append Google Sheet values.";
    return apiError(message, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ spreadsheetId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_sheets_update",
      productName: "Sheets"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { spreadsheetId } = await context.params;
    const payload = valuesSchema.parse(await request.json());
    const url = new URL(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${encodeURIComponent(payload.range)}`
    );
    url.searchParams.set("valueInputOption", payload.valueInputOption);

    const response = await fetch(url.toString(), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${google.accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        range: payload.range,
        values: payload.values
      })
    });

    if (!response.ok) throw new Error(await response.text());
    return apiSuccess({ result: await response.json() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update Google Sheet values.";
    return apiError(message, { status: 500 });
  }
}
