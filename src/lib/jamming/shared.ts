// Client-safe types and helpers for Bhajan Jamming (no DB or server imports).

export const HOLD_MINUTES = 10;
export const MAX_CONTACTS = 5;
export const IST = "Asia/Kolkata";

export type AdminStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "CANCELLED";
export type DisplayStatus =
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

export const STATUS_LABEL: Record<DisplayStatus, string> = {
  DRAFT: "Draft",
  CANCELLED: "Cancelled",
  COMPLETED: "Completed",
  PAUSED: "Paused",
  SCHEDULED: "Scheduled",
  REGISTRATION_CLOSED: "Registration closed",
  FULL: "Full",
  ACTIVE: "Active",
};

export const STATUS_TONE: Record<DisplayStatus, "success" | "warning" | "danger" | "info" | "neutral"> = {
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
  status: AdminStatus;
  eventStartsAt: Date | string;
  eventEndsAt: Date | string | null;
  registrationOpensAt: Date | string;
  registrationClosesAt: Date | string;
  slots: number | null;
};

/** Without an end time, an event counts as over at the end of its day in IST. */
export function eventOverAt(j: Pick<StatusInput, "eventStartsAt" | "eventEndsAt">): Date {
  if (j.eventEndsAt) return new Date(j.eventEndsAt);
  return new Date(`${istDate(j.eventStartsAt)}T23:59:59+05:30`);
}

export function displayStatus(j: StatusInput, booked: number, now = new Date()): DisplayStatus {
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
  eventStartsAt: string;
  eventEndsAt: string | null;
  registrationOpensAt: string;
  registrationClosesAt: string;
  pricePaise: number;
  status: DisplayStatus;
  /** null when there is no slot limit */
  seatsLeft: number | null;
  contacts: JammingContactView[];
  questions: JammingQuestionView[];
  isPreview: boolean;
  formToken: string;
};
