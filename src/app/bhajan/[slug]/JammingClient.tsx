"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PhoneInput, { isValidPhoneNumber } from "react-phone-number-input";
import "react-phone-number-input/style.css";
import {
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Ticket,
  Users,
} from "lucide-react";
import { FaInstagram, FaLinkedinIn, FaYoutube } from "react-icons/fa6";
import { toast } from "sonner";
import { InstrumentBackdrop, Manjira, Notes, Tabla } from "@/components/jamming/instruments";
import { QuestionField, inputClass } from "@/components/jamming/question-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { errorMessage } from "@/lib/utils";
import {
  calendarUrl,
  formatClock,
  formatDay,
  formatPrice,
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

export type Socials = { instagram?: string; youtube?: string; linkedin?: string };

type Done = { kind: "confirmed" | "refund"; reference: string };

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

export function JammingClient({ initial, slides, socials }: { initial: PublicJamming; slides: string[]; socials: Socials | null }) {
  const [jamming, setJamming] = useState(initial);
  const [slide, setSlide] = useState(0);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState<string | undefined>();
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [problem, setProblem] = useState("");
  const honeypot = useRef<HTMLInputElement>(null);
  const token = useRef("");
  const formToken = useRef(initial.formToken);
  const paid = jamming.pricePaise > 0;
  const emailQuestion = jamming.questions.find((q) => q.questionType === "EMAIL");
  const email = String((emailQuestion && answers[emailQuestion.id]) || "");

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => setSlide((s) => (s + 1) % slides.length), 4000);
    return () => clearInterval(timer);
  }, [slides.length]);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/public/jammings/${initial.slug}`, { cache: "no-store" });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.jamming) setJamming(data.jamming);
  }, [initial.slug]);
  useLiveRefresh(["jammings", "jamming_registrations", "jamming_payments"], refresh, 1500);

  const submitDetails = async (event: React.FormEvent) => {
    event.preventDefault();
    setProblem("");
    if (!phone || !isValidPhoneNumber(phone)) return setProblem("Enter a valid mobile number.");
    const missing = jamming.questions.find((q) => {
      const value = answers[q.id];
      return q.isRequired && (value === undefined || value === "" || (Array.isArray(value) && !value.length));
    });
    if (missing) return setProblem(`Please answer: ${missing.prompt}`);
    if (jamming.isPreview) return setProblem("This is a preview. Publish the jamming to accept registrations.");

    setBusy(true);
    try {
      const data = await post(`/api/public/jammings/${jamming.slug}/register`, {
        name,
        phone,
        answers,
        website: honeypot.current?.value ?? "",
        formToken: formToken.current,
      });
      token.current = data.token;
      if (data.confirmed) setDone({ kind: "confirmed", reference: data.reference });
      else setStep(2);
    } catch (err) {
      setProblem(errorMessage(err));
      void refresh();
    } finally {
      setBusy(false);
    }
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
            const result = await post("/api/public/jamming-payments/verify", {
              token: token.current,
              orderId: response.razorpay_order_id,
              paymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            setDone({ kind: result.outcome, reference: result.reference });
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

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[radial-gradient(circle_at_50%_0%,#fdf0dc_0%,#faf7f2_55%,#f5ecdc_100%)] px-4 pb-12 pt-24">
      <InstrumentBackdrop />

      <div className="relative mx-auto w-full max-w-xl rounded-[2rem] border border-[#e8dcc4] bg-white px-5 pb-8 pt-20 shadow-[0_30px_70px_-30px_rgba(28,31,74,0.35)] sm:px-9">
        <div className="absolute left-1/2 top-0 size-36 -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-full border-4 border-white bg-[#fdf0dc] shadow-xl ring-2 ring-[#b86a16]">
          {slides.map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${index === slide ? "opacity-100" : "opacity-0"}`}
            />
          ))}
        </div>
        <Tabla className="pointer-events-none absolute left-3 top-3 w-20 sm:left-6 sm:w-24" />
        <Manjira className="pointer-events-none absolute right-3 top-4 w-16 sm:right-6 sm:w-20" />

        <header className="text-center">
          <p className="font-display text-xl font-bold text-[#1c1f4a]">Sharath Kancherla</p>
          <div className="mx-auto mt-2 flex items-center justify-center gap-3" aria-hidden="true">
            <span className="h-px w-12 bg-[#e8dcc4]" />
            <Notes className="w-6" />
            <span className="h-px w-12 bg-[#e8dcc4]" />
          </div>
          {jamming.isPreview && (
            <p className="mt-3 rounded-full bg-[#edf2fa] px-3 py-1 text-xs font-semibold text-[#365f96]">
              Draft preview: only you can see this
            </p>
          )}
          <h1 className="mt-4 font-display text-3xl font-bold leading-tight text-[#1c1f4a]">{jamming.title}</h1>
        </header>

        {jamming.description && (
          <div
            className="mt-4 text-sm leading-relaxed text-[#5a5e7a] [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5"
            // Cleaned by an allow-list on the server before it is saved
            dangerouslySetInnerHTML={{ __html: jamming.description }}
          />
        )}

        <ul className="mt-5 grid gap-2 rounded-2xl bg-[#faf7f2] p-4 text-sm text-[#1c1f4a] sm:grid-cols-2">
          <li className="flex items-center gap-2"><CalendarDays className="size-4 text-[#b86a16]" />{formatDay(jamming.eventStartsAt)}</li>
          <li className="flex items-center gap-2">
            <Clock className="size-4 text-[#b86a16]" />
            {formatClock(jamming.eventStartsAt)}
            {jamming.eventEndsAt && ` to ${formatClock(jamming.eventEndsAt)}`} IST
          </li>
          {jamming.venue && (
            <li className="flex items-start gap-2 sm:col-span-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-[#b86a16]" />
              <span>
                {jamming.venue}
                {jamming.venueMapUrl && (
                  <a href={jamming.venueMapUrl} target="_blank" rel="noopener noreferrer" className="ml-2 font-semibold text-[#b86a16] underline">
                    View on map
                  </a>
                )}
              </span>
            </li>
          )}
          <li className="flex items-center gap-2"><Ticket className="size-4 text-[#b86a16]" />{formatPrice(jamming.pricePaise)}</li>
          {jamming.seatsLeft !== null && jamming.status === "ACTIVE" && (
            <li className="flex items-center gap-2"><Users className="size-4 text-[#b86a16]" />{jamming.seatsLeft} {jamming.seatsLeft === 1 ? "seat" : "seats"} left</li>
          )}
        </ul>

        <section className="mt-6" aria-live="polite">
          {done ? (
            <div className="space-y-3 text-center">
              {done.kind === "confirmed" ? (
                <>
                  <CheckCircle2 className="mx-auto size-14 text-[#3f7a4d]" />
                  <h2 className="font-display text-2xl font-bold text-[#1c1f4a]">Your slot is booked</h2>
                  <p className="text-sm text-[#5a5e7a]">Booking reference <strong className="text-[#1c1f4a]">{done.reference}</strong></p>
                  <Button asChild className={primary}>
                    <a href={calendarUrl(jamming)} target="_blank" rel="noopener noreferrer"><CalendarPlus /> Add to calendar</a>
                  </Button>
                </>
              ) : (
                <>
                  <Info className="mx-auto size-14 text-[#b86a16]" />
                  <h2 className="font-display text-2xl font-bold text-[#1c1f4a]">We could not give you a seat</h2>
                  <p className="text-sm text-[#5a5e7a]">
                    Your payment came through after the seats were taken. The organiser will refund it. Reference <strong>{done.reference}</strong>.
                  </p>
                </>
              )}
            </div>
          ) : closed ? (
            <div className="rounded-2xl border border-[#e8dcc4] bg-[#fdf0dc]/60 p-6 text-center">
              <h2 className="font-display text-xl font-bold text-[#1c1f4a]">{closed.title}</h2>
              <p className="mt-2 text-sm text-[#5a5e7a]">{closed.body}</p>
            </div>
          ) : (
            <>
              {paid && (
                <ol className="mb-5 flex items-center justify-center gap-3 text-xs font-semibold">
                  {["Your details", "Payment"].map((label, index) => (
                    <li key={label} aria-current={step === index + 1 ? "step" : undefined} className={`flex items-center gap-2 ${step >= index + 1 ? "text-[#1c1f4a]" : "text-[#9396ae]"}`}>
                      <span className={`flex size-6 items-center justify-center rounded-full ${step >= index + 1 ? "bg-[#b86a16] text-white" : "bg-[#f1ece0]"}`}>{index + 1}</span>
                      {label}
                    </li>
                  ))}
                </ol>
              )}

              {step === 1 ? (
                <form onSubmit={submitDetails} className="space-y-4">
                  <div className="space-y-1.5">
                    <label htmlFor="jam-name" className="block text-sm font-semibold text-[#1c1f4a]">{jamming.nameLabel} <span className="text-[#c0463a]">*</span></label>
                    {jamming.nameNote && <p className="text-xs italic text-[#5a5e7a]">{jamming.nameNote}</p>}
                    <Input id="jam-name" className={inputClass} required minLength={2} maxLength={120} autoComplete="name" placeholder="Your full name" value={name} onChange={(e) => setName(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="jam-phone" className="block text-sm font-semibold text-[#1c1f4a]">{jamming.phoneLabel} <span className="text-[#c0463a]">*</span></label>
                    {jamming.phoneNote && <p className="text-xs italic text-[#5a5e7a]">{jamming.phoneNote}</p>}
                    <PhoneInput
                      id="jam-phone"
                      international
                      defaultCountry="IN"
                      autoComplete="tel"
                      placeholder="Your mobile number"
                      value={phone}
                      onChange={(v) => setPhone(v)}
                      className="flex h-11 items-center rounded-xl border border-[#e8dcc4] bg-white px-3 [&_input]:w-full [&_input]:bg-transparent [&_input]:pl-2 [&_input]:text-sm [&_input]:outline-none"
                    />
                  </div>
                  {jamming.questions.map((question) => (
                    <QuestionField
                      key={question.id}
                      question={question}
                      value={answers[question.id]}
                      onChange={(value) => setAnswers((a) => ({ ...a, [question.id]: value }))}
                    />
                  ))}
                  {/* Honeypot: hidden from people, filled by bots */}
                  <div className="absolute -left-[9999px]" aria-hidden="true">
                    <label>
                      Website
                      <input ref={honeypot} type="text" name="website" tabIndex={-1} autoComplete="off" />
                    </label>
                  </div>
                  {problem && <p role="alert" className="rounded-xl bg-[#faf0ee] px-4 py-3 text-sm text-[#b13b2f]">{problem}</p>}
                  <Button type="submit" disabled={busy} className={primary}>
                    {busy && <Loader2 className="animate-spin" />}
                    {paid ? "Continue to payment" : "Book my slot"}
                  </Button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#e8dcc4] p-4 text-sm text-[#1c1f4a]">
                    <p className="font-semibold">{name}</p>
                    <p className="text-[#5a5e7a]">{phone}{email && ` · ${email}`}</p>
                    <div className="mt-3 flex items-center justify-between border-t border-dashed border-[#e8dcc4] pt-3">
                      <span>Amount to pay</span>
                      <span className="font-display text-2xl font-bold">{formatPrice(jamming.pricePaise)}</span>
                    </div>
                  </div>
                  {problem && <p role="alert" className="rounded-xl bg-[#faf0ee] px-4 py-3 text-sm text-[#b13b2f]">{problem}</p>}
                  <Button type="button" disabled={busy} onClick={pay} className={primary}>
                    {busy && <Loader2 className="animate-spin" />}
                    Pay {formatPrice(jamming.pricePaise)}
                  </Button>
                  <Button type="button" variant="ghost" className="w-full" disabled={busy} onClick={() => { setProblem(""); setStep(1); }}>
                    Edit my details
                  </Button>
                  <p className="text-center text-xs text-[#9396ae]">Payments are processed securely by Razorpay.</p>
                </div>
              )}
            </>
          )}
        </section>

        {jamming.contacts.length > 0 && (
          <section className="mt-8 border-t border-[#f1ece0] pt-5">
            <h2 className="text-center text-xs font-bold uppercase tracking-widest text-[#b86a16]">Questions? Reach us</h2>
            <ul className="mt-3 space-y-2">
              {jamming.contacts.map((contact) => (
                <li key={contact.phone} className="flex items-center justify-between gap-3 rounded-xl bg-[#faf7f2] px-4 py-2.5 text-sm">
                  <span className="min-w-0 truncate font-medium text-[#1c1f4a]">{contact.name}</span>
                  <span className="flex shrink-0 gap-2">
                    <a href={`tel:+${contact.phone}`} aria-label={`Call ${contact.name}`} className="flex size-9 items-center justify-center rounded-full bg-white text-[#1c1f4a] shadow-sm"><Phone className="size-4" /></a>
                    <a href={`https://wa.me/${contact.phone}`} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${contact.name}`} className="flex size-9 items-center justify-center rounded-full bg-[#eaf2eb] text-[#2f6a3d] shadow-sm"><MessageCircle className="size-4" /></a>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {socials && (
          <div className="mt-6 flex justify-center gap-3">
            {[
              { href: socials.instagram, label: "Instagram", Icon: FaInstagram },
              { href: socials.youtube, label: "YouTube", Icon: FaYoutube },
              { href: socials.linkedin, label: "LinkedIn", Icon: FaLinkedinIn },
            ].map(({ href, label, Icon }) =>
              href ? (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`Sharath Kancherla on ${label}`} className="flex size-10 items-center justify-center rounded-full border border-[#e8dcc4] text-[#b86a16] transition hover:bg-[#b86a16] hover:text-white">
                  <Icon className="size-4" />
                </a>
              ) : null,
            )}
          </div>
        )}
      </div>
    </main>
  );
}
