"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { ArrowDown, ArrowLeft, ArrowUp, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { RichDescriptionEditor } from "@/components/dashboard/campaigns/rich-description-editor";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TimeSelect } from "@/components/ui/time-select";
import { DEFAULT_NAME_LABEL, DEFAULT_PHONE_LABEL, WHATSAPP_PHONE_NOTE, DURATIONS, DURATION_MAX, DURATION_STEP, MAX_CONTACTS, QUESTION_TYPES, formatClock, formatDuration, istDate, istTime, type JammingQuestionView, type QuestionType } from "@/lib/jamming/shared";
import { errorMessage, getJsonOrError } from "@/lib/utils";

type Moment = { date: Date | undefined; time: string };
type Contact = { name: string; phone: string };
type Question = {
  key: string;
  id?: string;
  prompt: string;
  note: string;
  questionType: QuestionType;
  isRequired: boolean;
  options: string;
  maxRating: number;
};

type FormState = {
  title: string;
  description: string;
  hasVenue: boolean;
  venue: string;
  venueMapUrl: string;
  nameLabel: string;
  nameNote: string;
  phoneLabel: string;
  phoneNote: string;
  event: Moment;
  duration: number;
  opensOn: Date | undefined;
  openUntilEventDay: boolean;
  closesOn: Date | undefined;
  slots: string;
  price: string;
  sendWhatsapp: boolean;
  showSocials: boolean;
  contacts: Contact[];
  questions: Question[];
};

const emptyForm = (): FormState => ({
  title: "",
  description: "",
  hasVenue: false,
  venue: "",
  venueMapUrl: "",
  nameLabel: DEFAULT_NAME_LABEL,
  nameNote: "",
  phoneLabel: DEFAULT_PHONE_LABEL,
  phoneNote: WHATSAPP_PHONE_NOTE,
  event: { date: undefined, time: "18:00" },
  duration: 120,
  opensOn: new Date(),
  openUntilEventDay: true,
  closesOn: undefined,
  slots: "",
  price: "",
  sendWhatsapp: true,
  showSocials: true,
  contacts: [{ name: "", phone: "" }],
  questions: [],
});

// Times are always entered and shown as Indian time
const toIso = (m: Moment) => (m.date ? `${format(m.date, "yyyy-MM-dd")}T${m.time}:00+05:30` : "");

const toMoment = (value: string): Moment => {
  const [y, m, d] = istDate(value).split("-").map(Number);
  return { date: new Date(y, m - 1, d), time: istTime(value) };
};

const toDay = (date: Date | undefined) => (date ? format(date, "yyyy-MM-dd") : "");

// Older records may have no end time, or one that is not on a 15 minute step
const durationOf = (start: string, end: string | null) => {
  if (!end) return 120;
  const minutes = (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  return Math.min(DURATION_MAX, Math.max(DURATION_STEP, Math.round(minutes / DURATION_STEP) * DURATION_STEP));
};

const endOf = (start: Moment, duration: number) =>
  start.date ? new Date(new Date(toIso(start)).getTime() + duration * 60000).toISOString() : "";

const newKey = () => Math.random().toString(36).slice(2);

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-[#1c1f4a]">{title}</h2>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

export function JammingForm({ id }: { id?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [booked, setBooked] = useState(0);
  const [original, setOriginal] = useState({ when: "", venue: "", map: "" });
  const [askNotify, setAskNotify] = useState(false);
  const [paymentsReady, setPaymentsReady] = useState(true);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const data = await getJsonOrError(await fetch(`/api/jammings/${id}`), "Failed to load the jamming");
        const j = data.jamming;
        const event = toMoment(j.eventStartsAt);
        setForm({
          title: j.title,
          description: j.description ?? "",
          hasVenue: !!j.venue,
          venue: j.venue ?? "",
          venueMapUrl: j.venueMapUrl ?? "",
          nameLabel: j.nameLabel || DEFAULT_NAME_LABEL,
          nameNote: j.nameNote ?? "",
          phoneLabel: j.phoneLabel || DEFAULT_PHONE_LABEL,
          phoneNote: j.phoneNote ?? "",
          event,
          duration: durationOf(j.eventStartsAt, j.eventEndsAt),
          opensOn: toMoment(j.registrationOpensAt).date,
          openUntilEventDay: istDate(j.registrationClosesAt) === istDate(j.eventStartsAt),
          closesOn: toMoment(j.registrationClosesAt).date,
          slots: j.slots === null ? "" : String(j.slots),
          price: String(j.pricePaise / 100),
          sendWhatsapp: j.sendWhatsapp,
          showSocials: j.showSocials,
          contacts: data.contacts.map((c: Contact) => ({ name: c.name, phone: c.phone })),
          questions: data.questions.map((q: JammingQuestionView) => ({
            key: q.id,
            id: q.id,
            prompt: q.prompt,
            note: q.note ?? "",
            questionType: q.questionType,
            isRequired: q.isRequired,
            options: (q.config?.options ?? []).join("\n"),
            maxRating: q.config?.maxRating ?? 5,
          })),
        });
        setBooked(data.booked);
        setOriginal({ when: `${toIso(event)}|${durationOf(j.eventStartsAt, j.eventEndsAt)}`, venue: j.venue ?? "", map: j.venueMapUrl ?? "" });
        setPaymentsReady(data.paymentsConfigured);
      } catch (err) {
        toast.error(errorMessage(err));
        router.push("/dashboard/jamming");
      } finally {
        setLoading(false);
      }
    })();
  }, [id, router]);

  const updateQuestion = (key: string, patch: Partial<Question>) =>
    setForm((f) => ({ ...f, questions: f.questions.map((q) => (q.key === key ? { ...q, ...patch } : q)) }));

  const move = (index: number, by: number) =>
    setForm((f) => {
      const next = [...f.questions];
      const [item] = next.splice(index, 1);
      next.splice(index + by, 0, item);
      return { ...f, questions: next };
    });

  const save = async (notifyParticipants: boolean) => {
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        description: form.description,
        hasVenue: form.hasVenue,
        venue: form.venue,
        venueMapUrl: form.venueMapUrl.trim(),
        nameLabel: form.nameLabel,
        nameNote: form.nameNote,
        phoneLabel: form.phoneLabel,
        phoneNote: form.phoneNote,
        eventStartsAt: toIso(form.event),
        eventEndsAt: endOf(form.event, form.duration),
        registrationOpensOn: toDay(form.opensOn),
        openUntilEventDay: form.openUntilEventDay,
        registrationClosesOn: form.openUntilEventDay ? null : toDay(form.closesOn) || null,
        slots: form.slots ? Number(form.slots) : null,
        price: Number(form.price || 0),
        sendWhatsapp: form.sendWhatsapp,
        showSocials: form.showSocials,
        contacts: form.contacts.filter((c) => c.name.trim() || c.phone.trim()),
        questions: form.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          note: q.note,
          questionType: q.questionType,
          isRequired: q.isRequired,
          options: q.options.split("\n").map((o) => o.trim()).filter(Boolean),
          maxRating: q.maxRating,
        })),
        notifyParticipants,
      };
      await getJsonOrError(
        await fetch(id ? `/api/jammings/${id}` : "/api/jammings", {
          method: id ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }),
        "Failed to save",
      );
      toast.success(id ? "Changes saved." : "Saved as a draft. Publish it when you are ready.");
      router.push("/dashboard/jamming");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.event.date || !form.opensOn || (!form.openUntilEventDay && !form.closesOn)) {
      toast.error("Pick the event date and the registration dates.");
      return;
    }
    const changed = `${toIso(form.event)}|${form.duration}` !== original.when || (form.hasVenue ? form.venue.trim() : "") !== original.venue ||
      (form.hasVenue ? form.venueMapUrl.trim() : "") !== original.map;
    if (id && booked > 0 && changed) setAskNotify(true);
    else void save(false);
  };

  if (loading) return <PageLoader rows={6} />;

  return (
    <form onSubmit={submit} className="space-y-6">
      <PageHeader
        eyebrow={
          <Link href="/dashboard/jamming" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-[#b86a16]">
            <ArrowLeft className="size-3.5" /> All jammings
          </Link>
        }
        title={id ? "Edit Bhajan Jamming" : "New Bhajan Jamming"}
        description="All times are Indian Standard Time."
      />

      <Section title="About">
        <div className="space-y-1.5">
          <Label htmlFor="title">Title *</Label>
          <Input id="title" placeholder="e.g. Sankranti Bhajan Jamming" required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label>Description (optional)</Label>
          <RichDescriptionEditor
            value={form.description}
            onChange={(description) => set({ description })}
            placeholder="What happens at this jamming, what to bring, who can join…"
            showPlaceholder
          />
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span>
            <span className="block text-sm font-medium">Add a venue</span>
            <span className="block text-xs text-muted-foreground">Shown on the public page and in WhatsApp messages.</span>
          </span>
          <Switch checked={form.hasVenue} onCheckedChange={(hasVenue) => set({ hasVenue })} />
        </label>
        {form.hasVenue && (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="venue">Venue *</Label>
              <Input id="venue" required placeholder="e.g. Art of Living Centre, Hyderabad" maxLength={300} value={form.venue} onChange={(e) => set({ venue: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="venue-map">Google Maps link (optional)</Label>
              <Input id="venue-map" type="url" placeholder="https://maps.app.goo.gl/…" maxLength={600} value={form.venueMapUrl} onChange={(e) => set({ venueMapUrl: e.target.value })} />
            </div>
          </div>
        )}
      </Section>

      <Section title="Date and time">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Jamming date *</Label>
            <DatePicker
              placeholder="Pick the date"
              value={form.event.date}
              onChange={(date) => set({ event: { ...form.event, date } })}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Start time *</Label>
            <TimeSelect value={form.event.time} onChange={(time) => set({ event: { ...form.event, time } })} />
          </div>
          <div className="space-y-1.5">
            <Label>Duration *</Label>
            <Select value={String(form.duration)} onValueChange={(v) => set({ duration: Number(v) })}>
              <SelectTrigger className="w-full" aria-label="Duration">
                <SelectValue placeholder="How long" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {DURATIONS.map((minutes) => (
                  <SelectItem key={minutes} value={String(minutes)}>
                    {formatDuration(minutes)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.event.date && (
              <p className="text-xs text-muted-foreground">Ends at {formatClock(endOf(form.event, form.duration))}</p>
            )}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span>
            <span className="block text-sm font-medium">Registrations open until the event day</span>
            <span className="block text-xs text-muted-foreground">
              Switch off to pick an earlier closing date.
            </span>
          </span>
          <Switch checked={form.openUntilEventDay} onCheckedChange={(openUntilEventDay) => set({ openUntilEventDay })} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Registration opens on *</Label>
            <DatePicker
              placeholder="Pick the opening date"
              value={form.opensOn}
              onChange={(opensOn) => set({ opensOn })}
              disabledDates={(d) => !!form.event.date && toDay(d) > toDay(form.event.date)}
            />
          </div>
          {!form.openUntilEventDay && (
            <div className="space-y-1.5">
              <Label>Last day to register *</Label>
              <DatePicker
                placeholder="Pick the closing date"
                value={form.closesOn}
                onChange={(closesOn) => set({ closesOn })}
                disabledDates={(d) =>
                  toDay(d) < toDay(form.opensOn) || (!!form.event.date && toDay(d) > toDay(form.event.date))
                }
              />
            </div>
          )}
        </div>
      </Section>

      <Section title="Slots and price">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="slots">Number of slots</Label>
            <Input
              id="slots"
              inputMode="numeric"
              placeholder="e.g. 40 (empty = unlimited)"
              value={form.slots}
              onChange={(e) => set({ slots: e.target.value.replace(/\D/g, "") })}
            />
            <p className="text-xs text-muted-foreground">
              Leave empty for unlimited.{booked > 0 && ` ${booked} already booked.`}
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="price">Price in ₹ *</Label>
            <Input
              id="price"
              required
              inputMode="decimal"
              placeholder="e.g. 199 (0 for free)"
              value={form.price}
              onChange={(e) => set({ price: e.target.value.replace(/[^0-9.]/g, "") })}
            />
            {!paymentsReady && Number(form.price) > 0 && (
              <p className="text-xs text-[#9a5610]">Razorpay keys are not set, so payments will not work yet.</p>
            )}
          </div>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
          <span>
            <span className="block text-sm font-medium">Send WhatsApp confirmation</span>
            <span className="block text-xs text-muted-foreground">Sent when a participant is confirmed. The mobile number question carries a note about it; if you switch this off, clear that note yourself.</span>
          </span>
          <Switch checked={form.sendWhatsapp} onCheckedChange={(sendWhatsapp) =>
              // Fill the note only when there is none; removing it later is the admin's choice
              set({ sendWhatsapp, ...(sendWhatsapp && !form.phoneNote.trim() && { phoneNote: WHATSAPP_PHONE_NOTE }) })
            } />
        </label>
        <label className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <span>
            <span className="block text-sm font-medium">Show social links</span>
            <span className="block text-xs text-muted-foreground">Instagram, YouTube and LinkedIn at the bottom of this jamming&apos;s page.</span>
          </span>
          <Switch checked={form.showSocials} onCheckedChange={(showSocials) => set({ showSocials })} />
        </label>
      </Section>

      <Section title="Contact people" hint={`Shown on the public page and in WhatsApp messages. 1 to ${MAX_CONTACTS}.`}>
        {form.contacts.map((contact, index) => (
          <div key={index} className="flex gap-2">
            <Input
              aria-label={`Contact ${index + 1} name`}
              placeholder="Contact name"
              value={contact.name}
              onChange={(e) =>
                set({ contacts: form.contacts.map((c, i) => (i === index ? { ...c, name: e.target.value } : c)) })
              }
            />
            <Input
              aria-label={`Contact ${index + 1} mobile number`}
              placeholder="10 digit mobile number"
              inputMode="tel"
              value={contact.phone}
              onChange={(e) =>
                set({ contacts: form.contacts.map((c, i) => (i === index ? { ...c, phone: e.target.value } : c)) })
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Remove contact"
              disabled={form.contacts.length === 1}
              onClick={() => set({ contacts: form.contacts.filter((_, i) => i !== index) })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        {form.contacts.length < MAX_CONTACTS && (
          <Button type="button" variant="outline" size="sm" onClick={() => set({ contacts: [...form.contacts, { name: "", phone: "" }] })}>
            <Plus /> Add contact
          </Button>
        )}
      </Section>

      <Section title="Questions" hint="Name and mobile number are always asked, in your own words. Add anything else you need.">
        {(
          [
            { label: "nameLabel", note: "nameNote", kind: "Name", fallback: DEFAULT_NAME_LABEL },
            { label: "phoneLabel", note: "phoneNote", kind: "Mobile number", fallback: DEFAULT_PHONE_LABEL },
          ] as const
        ).map((fixed) => (
          <div key={fixed.label} className="space-y-3 rounded-lg border p-3">
            <p className="flex items-center gap-2 text-xs text-muted-foreground">
              <Lock className="size-3.5" /> {fixed.kind} answer, always required
            </p>
            <Input
              aria-label={`${fixed.kind} question`}
              placeholder={fixed.fallback}
              required
              maxLength={300}
              value={form[fixed.label]}
              onChange={(e) => set({ [fixed.label]: e.target.value })}
            />
            <Input
              aria-label={`${fixed.kind} helper note`}
              placeholder="Helper note (optional)"
              maxLength={500}
              value={form[fixed.note]}
              onChange={(e) => set({ [fixed.note]: e.target.value })}
            />
          </div>
        ))}

        {form.questions.map((q, index) => (
          <div key={q.key} className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                aria-label={`Question ${index + 1}`}
                placeholder={`Question ${index + 1}, e.g. Do you play an instrument?`}
                required
                maxLength={300}
                value={q.prompt}
                onChange={(e) => updateQuestion(q.key, { prompt: e.target.value })}
              />
              <Select value={q.questionType} onValueChange={(v) => updateQuestion(q.key, { questionType: v as QuestionType })}>
                <SelectTrigger className="w-full sm:w-48" aria-label="Answer type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUESTION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Input
              aria-label="Helper note"
              placeholder="Helper note (optional)"
              maxLength={500}
              value={q.note}
              onChange={(e) => updateQuestion(q.key, { note: e.target.value })}
            />
            {(q.questionType === "SINGLE_SELECT" || q.questionType === "MULTI_SELECT") && (
              <Textarea
                aria-label="Options"
                placeholder={"One option per line\nAdd a line saying Other to allow free text"}
                rows={4}
                value={q.options}
                onChange={(e) => updateQuestion(q.key, { options: e.target.value })}
              />
            )}
            {q.questionType === "STAR_RATING" && (
              <div className="flex items-center gap-2 text-sm">
                Stars
                <Input
                  className="w-20"
                  placeholder="5"
                  type="number"
                  min={3}
                  max={10}
                  value={q.maxRating}
                  onChange={(e) => updateQuestion(q.key, { maxRating: Number(e.target.value) })}
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <Switch checked={q.isRequired} onCheckedChange={(isRequired) => updateQuestion(q.key, { isRequired })} />
                Required
              </label>
              <div className="flex">
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move up" disabled={index === 0} onClick={() => move(index, -1)}>
                  <ArrowUp />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Move down" disabled={index === form.questions.length - 1} onClick={() => move(index, 1)}>
                  <ArrowDown />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Remove question" onClick={() => set({ questions: form.questions.filter((x) => x.key !== q.key) })}>
                  <Trash2 />
                </Button>
              </div>
            </div>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            set({
              questions: [
                ...form.questions,
                { key: newKey(), prompt: "", note: "", questionType: "SHORT_ANSWER", isRequired: false, options: "", maxRating: 5 },
              ],
            })
          }
        >
          <Plus /> Add question
        </Button>
      </Section>

      <div className="flex justify-end gap-2 pb-6">
        <Button asChild type="button" variant="outline">
          <Link href="/dashboard/jamming">Discard</Link>
        </Button>
        <Button type="submit" disabled={saving}>
          {saving && <Loader2 className="animate-spin" />}
          {id ? "Save changes" : "Save draft"}
        </Button>
      </div>

      <AlertDialog open={askNotify} onOpenChange={setAskNotify}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Tell participants about the change?</AlertDialogTitle>
            <AlertDialogDescription>
              The date, time or venue changed and {booked} people are booked. Send them the new details on WhatsApp?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => void save(false)}>Save without message</AlertDialogCancel>
            <AlertDialogAction onClick={() => void save(true)}>Save and send</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
