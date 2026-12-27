// Client-safe types and helpers for Bhajan Jamming (no DB or server imports).

export const HOLD_MINUTES = 10;
export const MAX_CONTACTS = 5;
export const IST = "Asia/Kolkata";
export const DEFAULT_NAME_LABEL = "Name";
export const DEFAULT_PHONE_LABEL = "Mobile number";
/** Starting note for the mobile number while WhatsApp confirmation is on; the admin may reword or clear it. */
export const WHATSAPP_PHONE_NOTE =
  "Please enter your number carefully. Your WhatsApp confirmation will be sent to this number.";

/** How long a jamming can run: 15 minutes to 6 hours, in 15 minute steps. */
export const DURATION_STEP = 15;
export const DURATION_MAX = 6 * 60;
export const DURATIONS = Array.from({ length: DURATION_MAX / DURATION_STEP }, (_, i) => (i + 1) * DURATION_STEP);
export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} ${hours === 1 ? "hr" : "hrs"}`, rest && `${rest} mins`].filter(Boolean).join(" ");
}

export type JammingStatus =
  | "DRAFT"
  | "CANCELLED"
  | "COMPLETED"
  | "PAUSED"
  | "SCHEDULED"
  | "REGISTRATION_CLOSED"
  | "FULL"
  | "ACTIVE";

export const QUESTION_TYPES = [
  { value: "SHORT_ANSWER", label: "Short answer" },
  { value: "LONG_ANSWER", label: "Long answer" },
  { value: "DATE", label: "Date" },
  { value: "NUMBER", label: "Number" },
  { value: "STAR_RATING", label: "Star rating" },
  { value: "SINGLE_SELECT", label: "Single choice" },
  { value: "MULTI_SELECT", label: "Multiple choice" },
  { value: "URL", label: "Link (URL)" },
  { value: "EMAIL", label: "Email" },
] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number]["value"];

export type JammingQuestionView = {
  id: string;
  prompt: string;
  note: string | null;
  questionType: QuestionType;
  isRequired: boolean;
  config: { options?: string[]; maxRating?: number };
};

export type JammingContactView = { name: string; phone: string };

export const STATUS_LABEL: Record<JammingStatus, string> = {
  DRAFT: "Draft",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
  PAUSED: "Paused",
  SCHEDULED: "Scheduled",
  REGISTRATION_CLOSED: "Registration closed",
  FULL: "Full",
  ACTIVE: "Active",
};

export const STATUS_TONE: Record<JammingStatus, "success" | "warning" | "danger" | "info" | "neutral"> = {
  DRAFT: "neutral",
  CANCELLED: "danger",
  COMPLETED: "info",
  PAUSED: "warning",
  SCHEDULED: "info",
  REGISTRATION_CLOSED: "warning",
  FULL: "warning",
  ACTIVE: "success",
};

type StatusInput = {
  status: JammingStatus;
  eventStartsAt: Date | string;
  registrationOpensAt: Date | string;
  registrationClosesAt: Date | string;
  slots: number | null;
};

/** A jamming counts as completed once its day is over in IST. */
export const eventOverAt = (j: Pick<StatusInput, "eventStartsAt">) =>
  new Date(`${istDate(j.eventStartsAt)}T23:59:59.999+05:30`);

/**
 * The status a jamming should have right now. DRAFT, CANCELLED and PAUSED are
 * set by the admin; everything else follows from the dates and the bookings.
 */
export function computeStatus(j: StatusInput, booked: number, now = new Date()): JammingStatus {
  if (j.status === "DRAFT") return "DRAFT";
  if (j.status === "CANCELLED") return "CANCELLED";
  if (now > eventOverAt(j)) return "COMPLETED";
  if (j.status === "PAUSED") return "PAUSED";
  if (now < new Date(j.registrationOpensAt)) return "SCHEDULED";
  if (now > new Date(j.registrationClosesAt)) return "REGISTRATION_CLOSED";
  if (j.slots !== null && booked >= j.slots) return "FULL";
  return "ACTIVE";
}

/** yyyy-MM-dd in IST */
export function istDate(value: Date | string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: IST }).format(new Date(value));
}

/** HH:mm (24h) in IST */
export function istTime(value: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: IST,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "-";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value));
}

export function formatDay(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

export function formatClock(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true }).format(
    new Date(value),
  );
}

export function formatPrice(paise: number | null | undefined): string {
  if (!paise) return "Free";
  return `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export const jammingPath = (slug: string) => `/bhajan/${slug}`;

export function calendarUrl(j: {
  title: string;
  venue: string | null;
  eventStartsAt: string | Date;
  eventEndsAt: string | Date | null;
}) {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, "");
  const start = new Date(j.eventStartsAt);
  const end = j.eventEndsAt ? new Date(j.eventEndsAt) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: j.title,
    dates: `${stamp(start)}/${stamp(end)}`,
    location: j.venue ?? "",
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** Everything the public page needs. Holds no information about other people. */
export type PublicJamming = {
  slug: string;
  title: string;
  description: string | null;
  venue: string | null;
  venueMapUrl: string | null;
  nameLabel: string;
  nameNote: string | null;
  phoneLabel: string;
  phoneNote: string | null;
  showSocials: boolean;
  eventStartsAt: string;
  eventEndsAt: string | null;
  registrationOpensAt: string;
  registrationClosesAt: string;
  pricePaise: number;
  status: JammingStatus;
  /** null when there is no slot limit */
  seatsLeft: number | null;
  contacts: JammingContactView[];
  questions: JammingQuestionView[];
  isPreview: boolean;
  formToken: string;
};
