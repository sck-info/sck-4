import { z } from "zod";
import { DURATION_MAX, DURATION_STEP, MAX_CONTACTS, QUESTION_TYPES, istDate } from "./shared";

const questionTypes = QUESTION_TYPES.map((t) => t.value) as [string, ...string[]];

/** Digits with country code, as stored: "919876543210". */
export const phoneSchema = z
  .string()
  .trim()
  .transform((value) => {
    const digits = value.replace(/\D/g, "").replace(/^0+/, "");
    return digits.length === 10 ? `91${digits}` : digits;
  })
  .refine((digits) => /^\d{8,15}$/.test(digits), "Enter a valid mobile number")
  .refine((digits) => !digits.startsWith("91") || /^91[6-9]\d{9}$/.test(digits), "Enter a valid mobile number");

const questionSchema = z
  .object({
    id: z.string().uuid().optional(),
    prompt: z.string().trim().min(1, "Every question needs its text").max(300),
    note: z.string().trim().max(500).optional().nullable(),
    questionType: z.enum(questionTypes),
    isRequired: z.boolean().default(false),
    options: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
    maxRating: z.number().int().min(3).max(10).default(5),
  })
  .superRefine((q, ctx) => {
    if (q.questionType !== "SINGLE_SELECT" && q.questionType !== "MULTI_SELECT") return;
    if (q.options.length === 0) {
      ctx.addIssue({ code: "custom", message: `Add at least one option to "${q.prompt}"` });
    }
    if (new Set(q.options.map((o) => o.toLowerCase())).size !== q.options.length) {
      ctx.addIssue({ code: "custom", message: `Options must be different in "${q.prompt}"` });
    }
  });

const dateTime = z.string().datetime({ offset: true, message: "Pick a date and time" });
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick both registration dates").refine((v) => !Number.isNaN(Date.parse(v)), "Pick a real date");

/** The last day people can register. */
export const registrationClosesOn = (data: {
  openUntilEventDay: boolean;
  registrationClosesOn?: string | null;
  eventStartsAt: string;
}) => (data.openUntilEventDay ? istDate(data.eventStartsAt) : (data.registrationClosesOn ?? ""));

export const jammingUpsertSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required").max(200),
    description: z.string().max(20000).optional().nullable(),
    hasVenue: z.boolean(),
    venue: z.string().trim().max(300).optional().nullable(),
    venueMapUrl: z
      .union([z.literal(""), z.string().trim().max(600).regex(/^https?:\/\/\S+$/i, "The map link must start with https://")])
      .optional()
      .nullable(),
    nameLabel: z.string().trim().min(1, "The name question needs its text").max(300),
    nameNote: z.string().trim().max(500).optional().nullable(),
    phoneLabel: z.string().trim().min(1, "The mobile number question needs its text").max(300),
    phoneNote: z.string().trim().max(500).optional().nullable(),
    eventStartsAt: dateTime,
    eventEndsAt: dateTime,
    registrationOpensOn: day,
    openUntilEventDay: z.boolean(),
    registrationClosesOn: day.optional().nullable(),
    slots: z.number().int().min(1, "Slots must be at least 1").max(100000).optional().nullable(),
    price: z
      .number()
      .min(0, "Price cannot be negative")
      .max(500000)
      .refine((v) => v === 0 || v >= 1, "Price must be 0 or at least ₹1"),
    sendWhatsapp: z.boolean(),
    showSocials: z.boolean(),
    contacts: z
      .array(z.object({ name: z.string().trim().min(1, "Contact name is required").max(120), phone: phoneSchema }))
      .min(1, "Add at least one contact")
      .max(MAX_CONTACTS, `At most ${MAX_CONTACTS} contacts`),
    questions: z.array(questionSchema).max(30).default([]),
    notifyParticipants: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.hasVenue && !data.venue) {
      ctx.addIssue({ code: "custom", message: "Enter the venue, or switch it off" });
    }
    const starts = new Date(data.eventStartsAt);
    const eventDay = istDate(starts);
    const closes = registrationClosesOn(data);
    if (!closes) {
      ctx.addIssue({ code: "custom", message: "Pick the last day of registration" });
    } else if (closes > eventDay) {
      ctx.addIssue({ code: "custom", message: "Registration cannot close after the event day" });
    } else if (closes < data.registrationOpensOn) {
      ctx.addIssue({ code: "custom", message: "Registration cannot close before it opens" });
    }
    const minutes = (new Date(data.eventEndsAt).getTime() - starts.getTime()) / 60000;
    if (minutes < DURATION_STEP || minutes > DURATION_MAX || minutes % DURATION_STEP !== 0) {
      ctx.addIssue({ code: "custom", message: "Pick a duration from 15 minutes to 6 hours" });
    }
  });

export type JammingUpsertInput = z.infer<typeof jammingUpsertSchema>;

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .max(120)
    .regex(/^[\p{L}\p{M}\s.'-]{2,}$/u, "Enter a valid name"),
  phone: phoneSchema,
  answers: z.record(z.string().uuid(), z.unknown()).default({}),
  // spam checks
  website: z.string().max(200).optional(),
  formToken: z.string().max(200),
});

/** First human-readable message of a failed parse. */
export const firstError = (error: z.ZodError) => error.issues[0]?.message ?? "Please check the form";
