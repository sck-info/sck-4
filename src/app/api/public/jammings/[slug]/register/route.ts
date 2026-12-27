import { after, NextResponse } from "next/server";
import { rememberRegistration } from "@/lib/jamming/done-cookie";
import { fail, handle, readJson } from "@/lib/jamming/http";
import { dispatchMessages } from "@/lib/jamming/messages";
import { registerLead } from "@/lib/jamming/server";
import { clientIp, withinLimit } from "@/lib/jamming/spam";
import { checkFormToken, makeRegistrationToken } from "@/lib/jamming/tokens";
import { firstError, registerSchema } from "@/lib/jamming/validators";

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handle(async () => {
    const { slug } = await params;
    // Generous per address: many people can share one network at a venue
    if (!(await withinLimit(`register:ip:${clientIp(req)}`, 30))) {
      return fail("Too many tries. Please wait a few minutes.", 429);
    }

    const parsed = registerSchema.safeParse(await readJson(req, 50_000));
    if (!parsed.success) return fail(firstError(parsed.error));
    const { website, formToken, ...input } = parsed.data;

    // Honeypot: people never see this field, so anything in it is a bot
    if (website) return fail("Could not submit the form.");
    const token = checkFormToken(formToken);
    if (token === "invalid") return fail("This page is out of date. Please reload and try again.");
    if (token === "too-fast") return fail("That was very quick. Please check your details and try again.");

    if (!(await withinLimit(`register:phone:${input.phone}`, 8))) {
      return fail("Too many tries for this number. Please wait a few minutes.", 429);
    }

    const { jammingId, registration, confirmed } = await registerLead(slug, input);
    if (confirmed) after(() => dispatchMessages(jammingId));

    const res = NextResponse.json({
      success: true,
      confirmed,
      reference: confirmed ? registration.reference : null,
      token: makeRegistrationToken(registration.id),
    });
    return confirmed ? rememberRegistration(res, slug, registration.id) : res;
  });
}
