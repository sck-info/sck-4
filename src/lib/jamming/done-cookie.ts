import type { NextResponse } from "next/server";
import { jammingPath } from "./shared";
import { makeRegistrationToken } from "./tokens";

export const DONE_COOKIE = "jam_done";

/**
 * Lets only this browser open the thank-you page, so no name, number or
 * reference has to travel in the address bar.
 */
export function rememberRegistration(res: NextResponse, slug: string, registrationId: string) {
  res.cookies.set(DONE_COOKIE, makeRegistrationToken(registrationId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: `${jammingPath(slug)}/thank-you`,
    maxAge: 7 * 24 * 60 * 60,
  });
  return res;
}
