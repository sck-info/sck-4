import { createSign } from "crypto";

// The few Google Sheets calls the sync needs, signed with a service account.
// Nothing here deletes or clears anything.

type ServiceAccount = { client_email: string; private_key: string };

export class SheetError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function serviceAccount(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  try {
    const key = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    return key.client_email && key.private_key ? key : null;
  } catch {
    return null;
  }
}

/** The address a sheet has to be shared with. */
export const sheetEmail = () => serviceAccount()?.client_email ?? null;

export function spreadsheetId(url: string) {
  return url.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/)?.[1] ?? null;
}

async function accessToken(key: ServiceAccount) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const body = `${part({ alg: "RS256", typ: "JWT" })}.${part({
    iss: key.client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 600,
  })}`;
  const assertion = `${body}.${createSign("RSA-SHA256").update(body).sign(key.private_key, "base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.access_token) throw new SheetError("Google did not accept the service account key.", 503);
  return data.access_token as string;
}

export type SheetCall = <T = unknown>(path: string, body?: unknown) => Promise<T>;

/** Calls on one spreadsheet. */
export async function openSpreadsheet(id: string): Promise<SheetCall> {
  const key = serviceAccount();
  if (!key) throw new SheetError("Google Sheets is not set up on this site yet.", 503);
  const token = await accessToken(key);

  return async <T>(path: string, body?: unknown) => {
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${id}${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return data as T;
    if (res.status === 403) throw new SheetError(`Share the sheet with ${key.client_email} as Editor, then sync again.`);
    if (res.status === 404) throw new SheetError("That Google Sheet was not found. Check the link.");
    throw new SheetError(`Google Sheets said: ${data.error?.message ?? res.status}`, 502);
  };
}
