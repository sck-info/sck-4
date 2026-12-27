import { z } from "zod";
import { MAX_CONTACTS, QUESTION_TYPES } from "./shared";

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

export const jammingUpsertSchema = z
  .object({
    title: z.string().trim().min(2, "Title is required").max(200),
    description: z.string().max(20000).optional().nullable(),
    venue: z.string().trim().max(300).optional().nullable(),
    eventStartsAt: dateTime,
    eventEndsAt: dateTime.optional().nullable(),
    registrationOpensAt: dateTime,
    registrationClosesAt: dateTime,
    slots: z.number().int().min(1, "Slots must be at least 1").max(100000).optional().nullable(),
    price: z
      .number()
      .min(0, "Price cannot be negative")
      .max(500000)
      .refine((v) => v === 0 || v >= 1, "Price must be 0 or at least ₹1"),
    sendWhatsapp: z.boolean(),
    contacts: z
      .array(z.object({ name: z.string().trim().min(1, "Contact name is required").max(120), phone: phoneSchema }))
      .min(1, "Add at least one contact")
      .max(MAX_CONTACTS, `At most ${MAX_CONTACTS} contacts`),
    questions: z.array(questionSchema).max(30).default([]),
    notifyParticipants: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    const opens = new Date(data.registrationOpensAt);
    const closes = new Date(data.registrationClosesAt);
    const starts = new Date(data.eventStartsAt);
    if (closes <= opens) {
      ctx.addIssue({ code: "custom", message: "Registration must close after it opens" });
    }
    if (data.eventEndsAt && new Date(data.eventEndsAt) <= starts) {
      ctx.addIssue({ code: "custom", message: "The event must end after it starts" });
    }
    const over = data.eventEndsAt ? new Date(data.eventEndsAt) : new Date(starts.getTime() + 24 * 60 * 60 * 1000);
    if (closes > over) {
      ctx.addIssue({ code: "custom", message: "Registration must close before the event is over" });
    }
  });

export type JammingUpsertInput = z.infer<typeof jammingUpsertSchema>;

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .max(120)
    .regex(/^[\p{L}\p{M}\s.'-]{2,}$/u, "Enter a valid name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email").max(150),
  phone: phoneSchema,
  answers: z.record(z.string().uuid(), z.unknown()).default({}),
  // spam checks
  website: z.string().max(200).optional(),
  formToken: z.string().max(200),
});

/** First human-readable message of a failed parse. */
export const firstError = (error: z.ZodError) => error.issues[0]?.message ?? "Please check the form";
