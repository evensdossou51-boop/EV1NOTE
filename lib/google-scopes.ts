export const GOOGLE_BASE_SCOPES = ["openid", "email", "profile"] as const;

export const GOOGLE_PRODUCT_SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/tasks",
  "https://www.googleapis.com/auth/gmail.modify",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/contacts",
  "https://www.googleapis.com/auth/contacts.readonly",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/documents",
  "https://www.googleapis.com/auth/spreadsheets"
] as const;

export const GOOGLE_ALL_SCOPES = [
  ...GOOGLE_BASE_SCOPES,
  ...GOOGLE_PRODUCT_SCOPES
] as const;

export const GOOGLE_BASE_SCOPES_STRING = GOOGLE_BASE_SCOPES.join(" ");
export const GOOGLE_ALL_SCOPES_STRING = GOOGLE_ALL_SCOPES.join(" ");
