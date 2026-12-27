"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import { ArrowDown, ArrowLeft, CalendarDays, Check, ChevronDown, Clock, Loader2, Lock, MapPin, Phone, Ticket } from "lucide-react";
import { toast } from "sonner";
import { FaWhatsapp } from "react-icons/fa6";
import { JammingBackdrop, PhotoCard, SocialFooter, cardClass } from "@/components/jamming/shell";
import { QuestionField, inputClass } from "@/components/jamming/question-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import type { Socials } from "@/lib/jamming/page-data";
import { errorMessage } from "@/lib/utils";
import {
  jammingPath,
  formatClock,
  formatDay,
  formatPrice,
  type JammingQuestionView,
  type JammingStatus,
  type PublicJamming,
} from "@/lib/jamming/shared";

type CheckoutResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  error?: { description?: string };
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: CheckoutResponse) => void) => void;
    };
  }
}

const primary = "h-12 w-full rounded-full bg-[#1c1f4a] text-sm font-semibold text-white hover:bg-[#2a2e66]";

function loadCheckout() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true);
    script.onerror = () => {
      script.remove();
      resolve(false);
    };
    document.body.appendChild(script);
  });
}

async function post(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong. Please try again.");
  return data;
}

function statusMessage(status: JammingStatus, opensAt: string) {
  switch (status) {
    case "CANCELLED":
      return { title: "This jamming has been cancelled", body: "We'll catch up again soon. Hari Om 🙏" };
    case "COMPLETED":
      return { title: "This jamming is completed", body: "Thank you for the lovely time. See you at the next one." };
    case "PAUSED":
      return { title: "Registrations are paused", body: "Please check back a little later." };
    case "SCHEDULED":
      return { title: "Registrations open soon", body: `They open on ${formatDay(opensAt)}.` };
    case "REGISTRATION_CLOSED":
      return { title: "Registrations are closed", body: "We hope to see you at the next jamming." };
    default:
      return { title: "Slots are filled", body: "Every seat is taken. We hope to see you at the next one." };
  }
}

const empty = (value: unknown) => value === undefined || value === "" || (Array.isArray(value) && !value.length);

/** What is wrong with one answer, in words the person can act on. */
function answerProblem(question: JammingQuestionView, value: unknown) {
  if (empty(value)) return question.isRequired ? "Please answer this." : "";
  if (question.questionType === "EMAIL" && !/^\S+@\S+\.\S+$/.test(String(value).trim())) return "Enter a valid email address.";
  if (question.questionType === "URL" && !URL.canParse(String(value))) return "Enter a full link, starting with https://";
  return "";
}

const fieldError = (message?: string) =>
  message ? <p role="alert" className="text-xs font-medium text-[#b13b2f]">{message}</p> : null;

function Detail({ Icon, label, children }: { Icon: typeof Clock; label: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fdf0dc] text-[#b86a16]">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 text-sm">
        <span className="block text-xs text-[#9396ae]">{label}</span>
        <span className="block font-semibold text-[#1c1f4a]">{children}</span>
      </span>
    </li>
  );
}

function Steps({ step, second, onBack }: { step: 1 | 2; second: string; onBack: () => void }) {
  return (
    <ol className="grid grid-cols-2 gap-3">
      {["Your details", second].map((label, index) => {
        const number = index + 1;
        const done = step > number;
        const active = step === number;
        const body = (
          <>
            <span className={`block h-1.5 rounded-full ${active || done ? "bg-[#b86a16]" : "bg-[#f1ece0]"}`} />
            <span className="mt-2 flex items-center gap-2">
              <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${active || done ? "bg-[#b86a16] text-white" : "bg-[#f1ece0] text-[#9396ae]"}`}>
                {done ? <Check className="size-4" /> : number}
              </span>
              <span>
                <span className="block text-[11px] font-bold uppercase tracking-widest text-[#9396ae]">Step {number}</span>
                <span className={`block text-sm font-semibold ${active || done ? "text-[#1c1f4a]" : "text-[#9396ae]"}`}>{label}</span>
              </span>
            </span>
          </>
        );
        return (
          <li key={number} aria-current={active ? "step" : undefined}>
            {done ? (
              <button type="button" onClick={onBack} className="w-full cursor-pointer text-left">{body}</button>
            ) : (
              body
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function JammingClient({ initial, slides, socials }: { initial: PublicJamming; slides: string[]; socials: Socials | null }) {
  const [jamming, setJamming] = useState(initial);
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState<string | undefined>();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formCard = useRef<HTMLElement>(null);
  const movedSteps = useRef(false);
  const honeypot = useRef<HTMLInputElement>(null);
  const token = useRef("");
  const formToken = useRef(initial.formToken);
  const paid = jamming.pricePaise > 0;
  const emailQuestion = jamming.questions.find((q) => q.questionType === "EMAIL");
  const email = String((emailQuestion && answers[emailQuestion.id]) || "");

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/public/jammings/${initial.slug}`, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.jamming) setJamming(data.jamming);
  }, [initial.slug]);
  useLiveRefresh(["jammings", "jamming_registrations", "jamming_payments"], refresh, 1500);

  const thankYou = () => router.push(`${jammingPath(initial.slug)}/thank-you`);

  // Each step starts at the top of the card, not halfway down the last one
  useEffect(() => {
    if (!movedSteps.current) return;
    formCard.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  const goTo = (next: 1 | 2) => {
    movedSteps.current = true;
    setProblem("");
    setStep(next);
  };

  const clearError = (key: string) =>
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([field]) => field !== key)));

  const findErrors = () => {
    const found: Record<string, string> = {};
    if (name.trim().length < 2) found.name = "Please enter your name.";
    if (!phone || !isValidPhoneNumber(phone)) found.phone = "Enter a valid mobile number.";
    for (const q of jamming.questions) {
      const message = answerProblem(q, answers[q.id]);
      if (message) found[q.id] = message;
    }
    return found;
  };

  const register = async () => {
    if (jamming.isPreview) return setProblem("This is a preview. Publish the jamming to accept registrations.");
    setBusy(true);
    setProblem("");
    try {
      const data = await post(`/api/public/jammings/${jamming.slug}/register`, {
        name,
        phone,
        answers,
        website: honeypot.current?.value ?? "",
        formToken: formToken.current,
      });
      token.current = data.token;
      if (data.confirmed) thankYou();
      else goTo(2);
    } catch (err) {
      setProblem(errorMessage(err));
      void refresh();
    } finally {
      setBusy(false);
    }
  };

  const submitDetails = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProblem("");
    const found = findErrors();
    setErrors(found);
    if (Object.keys(found).length) {
      const form = event.currentTarget;
      // After the messages are on screen
      requestAnimationFrame(() => {
        const first = form.querySelector<HTMLElement>("[data-invalid]");
        first?.scrollIntoView({ behavior: "smooth", block: "center" });
        first?.querySelector<HTMLElement>("input, textarea, button")?.focus({ preventScroll: true });
      });
      return;
    }
    // A paid seat is saved as a lead now; a free one is booked on confirm
    if (paid) void register();
    else goTo(2);
  };

  const pay = async () => {
    setProblem("");
    setBusy(true);
    try {
      if (!(await loadCheckout()) || !window.Razorpay) throw new Error("Could not open the payment window. Check your connection.");
      const order = await post("/api/public/jamming-payments/start", { token: token.current });
      const report = (event: "dismissed" | "failed", reason?: string) =>
        post("/api/public/jamming-payments/attempt", { token: token.current, orderId: order.orderId, event, reason }).catch(() => {});

      const checkout = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: "INR",
        name: "Sharath Kancherla",
        description: order.title.slice(0, 250),
        prefill: { name, email: email || undefined, contact: phone },
        theme: { color: "#1c1f4a" },
        handler: async (response: CheckoutResponse) => {
          setBusy(true);
          try {
            await post("/api/public/jamming-payments/verify", {
              token: token.current,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            thankYou();
          } catch (err) {
            setProblem(errorMessage(err));
          } finally {
            setBusy(false);
          }
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            void report("dismissed");
          },
        },
      });
      checkout.on("payment.failed", (response) => void report("failed", response?.error?.description));
      checkout.open();
    } catch (err) {
      setProblem(errorMessage(err));
      setBusy(false);
      toast.error(errorMessage(err));
      void refresh();
    }
  };

  const closed = jamming.status === "ACTIVE" ? null : statusMessage(jamming.status, jamming.registrationOpensAt);

  const summary: [string, string][] = [
    [jamming.nameLabel, name],
    [jamming.phoneLabel, phone ?? ""],
    ...jamming.questions
      .filter((q) => !empty(answers[q.id]))
      .map((q): [string, string] => {
        const value = answers[q.id];
        return [q.prompt, Array.isArray(value) ? value.join(", ") : String(value)];
      }),
  ];

  const problemBox = problem && (
    <p role="alert" className="rounded-xl bg-[#faf0ee] px-4 py-3 text-sm text-[#b13b2f]">{problem}</p>
  );

  return (
    <JammingBackdrop>
      <PhotoCard slides={slides} compact className="mx-auto w-full max-w-5xl">
        <header className="mt-1 text-center">
          {jamming.isPreview && (
            <p className="mb-2 inline-block rounded-full bg-[#edf2fa] px-3 py-1 text-xs font-semibold text-[#365f96]">
              Draft preview: only you can see this
            </p>
          )}
          <h1 className="font-display text-2xl font-bold leading-tight text-[#1c1f4a] sm:text-3xl">{jamming.title}</h1>
          {jamming.description && (
            <div
              className="mx-auto mt-1.5 max-w-2xl text-sm leading-snug text-[#3d4166] [&_ol]:mx-auto [&_ol]:w-fit [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:text-left [&_ul]:mx-auto [&_ul]:w-fit [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:text-left"
              // Cleaned by an allow-list on the server before it is saved
              dangerouslySetInnerHTML={{ __html: jamming.description }}
            />
          )}
          {!closed && (
            <Button asChild className={`mt-3 lg:hidden ${primary}`}>
              <a href="#register">Register now <ArrowDown /></a>
            </Button>
          )}
        </header>
      </PhotoCard>

      <div className="relative mx-auto mt-6 grid w-full max-w-5xl items-start gap-6 lg:grid-cols-[7fr_5fr]">
        {/* Details first on a phone, on the right on a wide screen */}
        <aside className={`p-5 sm:p-6 lg:order-2 ${cardClass}`}>
          <h2 className="text-xs font-bold uppercase tracking-widest text-[#b86a16]">Event details</h2>
          <ul className="mt-4 space-y-4">
            <Detail Icon={CalendarDays} label="Date">{formatDay(jamming.eventStartsAt)}</Detail>
            <Detail Icon={Clock} label="Time">
              {formatClock(jamming.eventStartsAt)}
              {jamming.eventEndsAt && ` to ${formatClock(jamming.eventEndsAt)}`} IST
            </Detail>
            {jamming.venue && (
              <Detail Icon={MapPin} label="Venue">
                {jamming.venue}
                {jamming.venueMapUrl && (
                  <a href={jamming.venueMapUrl} target="_blank" rel="noopener noreferrer" className="block text-[#b86a16] underline">
                    View on map
                  </a>
                )}
              </Detail>
            )}
            <Detail Icon={Ticket} label="Price">{formatPrice(jamming.pricePaise)}</Detail>
          </ul>

          {jamming.contacts.length > 0 && (
            <details open className="group mt-4 border-t border-[#f1ece0] pt-3">
              <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-bold uppercase tracking-widest text-[#b86a16] [&::-webkit-details-marker]:hidden">
                Questions? Contact us
                <ChevronDown className="size-4 transition group-open:rotate-180" />
              </summary>
              <ul className="mt-1.5">
                {jamming.contacts.map((contact) => (
                  <li key={contact.phone} className="flex items-center justify-between gap-2 py-0.5">
                    <span className="min-w-0 truncate text-[13px] font-medium text-[#1c1f4a]">{contact.name}</span>
                    <span className="flex shrink-0 gap-1.5">
                      <a href={`tel:+${contact.phone}`} aria-label={`Call ${contact.name}`} title="Call" className="flex size-7 items-center justify-center rounded-full border border-[#e8dcc4] text-[#1c1f4a]"><Phone className="size-3.5" /></a>
                      <a href={`https://wa.me/${contact.phone}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${contact.name}`} title="WhatsApp" className="flex size-7 items-center justify-center rounded-full bg-[#2f6a3d] text-white"><FaWhatsapp className="size-3.5" /></a>
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </aside>

        <section id="register" ref={formCard} aria-live="polite" className={`scroll-mt-4 p-5 sm:p-8 lg:order-1 ${cardClass}`}>
          {/* Honeypot: hidden from people, filled by bots */}
          <div className="absolute -left-[9999px]" aria-hidden="true">
            <label>
              Website
              <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>

          {closed ? (
            <div className="py-10 text-center">
              <h2 className="font-display text-2xl font-bold text-[#1c1f4a]">{closed.title}</h2>
              <p className="mt-2 text-sm text-[#5a5e7a]">{closed.body}</p>
            </div>
          ) : (
            <>
              <Steps step={step} second={paid ? "Payment" : "Confirm"} onBack={() => goTo(1)} />

              <div className="mb-5 mt-6">
                <h2 className="font-display text-2xl font-bold text-[#1c1f4a]">
                  {step === 1 ? "Tell us about you" : paid ? "Check and pay" : "Check and confirm"}
                </h2>
                <p className="mt-1 text-sm text-[#5a5e7a]">
                  {step === 1 ? "It takes less than a minute. Fields marked * are needed." : "Make sure everything is right before you go on."}
                </p>
              </div>

              {step === 1 ? (
                <form onSubmit={submitDetails} noValidate className="space-y-5">
                  <div className="space-y-1.5" data-invalid={errors.name ? "" : undefined}>
                    <label htmlFor="jam-name" className="block text-sm font-semibold text-[#1c1f4a]">{jamming.nameLabel} <span className="text-[#c0463a]">*</span></label>
                    {jamming.nameNote && <p className="text-xs italic text-[#5a5e7a]">{jamming.nameNote}</p>}
                    <Input id="jam-name" className={inputClass} maxLength={120} autoComplete="name" placeholder="Your full name" aria-invalid={!!errors.name} value={name} onChange={(e) => { setName(e.target.value); clearError("name"); }} />
                    {fieldError(errors.name)}
                  </div>
                  <div className="space-y-1.5" data-invalid={errors.phone ? "" : undefined}>
                    <label htmlFor="jam-phone" className="block text-sm font-semibold text-[#1c1f4a]">{jamming.phoneLabel} <span className="text-[#c0463a]">*</span></label>
                    {jamming.phoneNote && <p className="text-xs italic text-[#5a5e7a]">{jamming.phoneNote}</p>}
                    <PhoneInput
                      id="jam-phone"
                      international
                      defaultCountry="IN"
                      autoComplete="tel"
                      placeholder="Your mobile number"
                      aria-invalid={!!errors.phone}
                      value={phone}
                      onChange={(v) => { setPhone(v); clearError("phone"); }}
                      className={`flex h-11 items-center rounded-xl border bg-white px-3 focus-within:ring-2 focus-within:ring-[#b86a16]/40 [&_input]:w-full [&_input]:bg-transparent [&_input]:pl-2 [&_input]:text-sm [&_input]:outline-none ${errors.phone ? "border-[#b13b2f]" : "border-[#e8dcc4]"}`}
                    />
                    {fieldError(errors.phone)}
                  </div>
                  {jamming.questions.map((question) => (
                    <QuestionField
                      key={question.id}
                      question={question}
                      value={answers[question.id]}
                      error={errors[question.id]}
                      onChange={(value) => { setAnswers((a) => ({ ...a, [question.id]: value })); clearError(question.id); }}
                    />
                  ))}
                  {problemBox}
                  <Button type="submit" disabled={busy} className={primary}>
                    {busy && <Loader2 className="animate-spin" />}
                    {paid ? `Continue to pay ${formatPrice(jamming.pricePaise)}` : "Continue"}
                  </Button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#e8dcc4] text-sm">
                    <dl className="divide-y divide-[#f1ece0] px-4">
                      {summary.map(([label, value], index) => (
                        <div key={index} className="flex justify-between gap-4 py-2.5">
                          <dt className="text-[#5a5e7a]">{label}</dt>
                          <dd className="max-w-[65%] break-words text-right font-medium text-[#1c1f4a]">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    <div className="flex items-center justify-between rounded-b-2xl bg-[#fdf0dc]/70 px-4 py-3 text-[#1c1f4a]">
                      <span className="font-semibold">{paid ? "Amount to pay" : "Amount"}</span>
                      <span className="font-display text-2xl font-bold">{formatPrice(jamming.pricePaise)}</span>
                    </div>
                  </div>
                  {problemBox}
                  <Button type="button" disabled={busy} onClick={paid ? pay : register} className={primary}>
                    {busy && <Loader2 className="animate-spin" />}
                    {paid ? `Pay ${formatPrice(jamming.pricePaise)}` : "Confirm my slot"}
                  </Button>
                  <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => goTo(1)}>
                    <ArrowLeft /> Edit my details
                  </Button>
                  {paid && (
                    <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#9396ae]">
                      <Lock className="size-3" /> Payments are processed securely by Razorpay.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {jamming.showSocials && <SocialFooter socials={socials} />}
    </JammingBackdrop>
  );
}
