"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  Loader2,
  Phone,
  Plus,
  Save,
  Star,
  Trash2,
  GripVertical,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/dashboard/empty-state";
import { PageLoader } from "@/components/dashboard/page-loader";
import { RichDescriptionEditor } from "@/components/dashboard/campaigns/rich-description-editor";
import { getJsonOrError } from "@/lib/utils";
import type {
  CampaignContact,
  CampaignQuestion,
  CampaignSection,
} from "@/types/campaign";

type QuestionForm = {
  id?: string;
  tempId: string;
  prompt: string;
  note: string;
  questionType: string;
  isRequired: boolean;
  optionsText: string;
  maxRating: number | "";
};

type SectionForm = {
  id?: string;
  tempId: string;
  title: string;
  description: string;
  questions: QuestionForm[];
};

type ContactForm = {
  id?: string;
  tempId: string;
  name: string;
  phoneNumber: string;
  availabilityStatus: string;
  timings: string;
};

type FormState = {
  title: string;
  description: string;
  thankYouMessage: string;
  allowMultipleSubmissions: boolean;
  sections: SectionForm[];
  contacts: ContactForm[];
};

const QUESTION_TYPES = [
  { value: "SHORT_ANSWER", label: "Short answer" },
  { value: "LONG_ANSWER", label: "Long answer" },
  { value: "DATE", label: "Date" },
  { value: "NUMBER", label: "Number" },
  { value: "STAR_RATING", label: "Star rating" },
  { value: "SINGLE_SELECT", label: "Single select" },
  { value: "MULTI_SELECT", label: "Multi select" },
  { value: "URL", label: "URL" },
];

const newQuestion = (overrides: Partial<QuestionForm> = {}): QuestionForm => ({
  tempId: crypto.randomUUID(),
  prompt: "",
  note: "",
  questionType: "SHORT_ANSWER",
  isRequired: false,
  optionsText: "Option 1\nOption 2",
  maxRating: 5,
  ...overrides,
});

const initialCreateState = (): FormState => ({
  title: "",
  description: "",
  thankYouMessage: "Thank you. Your response has been recorded.",
  allowMultipleSubmissions: false,
  sections: [
    {
      tempId: crypto.randomUUID(),
      title: "General Section",
      description: "",
      questions: [newQuestion({ prompt: "What is your feedback?" })],
    },
  ],
  contacts: [],
});

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || to >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

function validate(form: FormState): string | null {
  if (!form.title.trim()) return "Form heading title is required.";
  if (form.sections.length === 0) return "Add at least one section.";
  for (let s = 0; s < form.sections.length; s += 1) {
    const section = form.sections[s];
    const label = section.title.trim() || `Section ${s + 1}`;
    if (section.questions.length === 0 && !section.description.replace(/<[^>]*>/g, "").trim()) {
      return `"${label}" has no questions. Add a question or a description.`;
    }
    for (let q = 0; q < section.questions.length; q += 1) {
      const question = section.questions[q];
      if (!question.prompt.trim()) {
        return `"${label}" · question ${q + 1} needs a prompt.`;
      }
      if (question.questionType === "SINGLE_SELECT" || question.questionType === "MULTI_SELECT") {
        const options = question.optionsText
          .split("\n")
          .map((o) => o.trim().toLowerCase())
          .filter(Boolean);
        if (options.length === 0) return `"${label}" · question ${q + 1} needs at least one option.`;
        if (new Set(options).size !== options.length) {
          return `"${label}" · question ${q + 1} has duplicate options.`;
        }
      }
    }
  }
  return null;
}

function buildBody(form: FormState) {
  return {
    title: form.title.trim(),
    description: form.description.trim() || null,
    thankYouMessage: form.thankYouMessage.trim() || null,
    allowMultipleSubmissions: form.allowMultipleSubmissions,
    contacts: form.contacts.map((c) => ({
      name: c.name.trim(),
      phoneNumber: c.phoneNumber.trim() || null,
      availabilityStatus: c.availabilityStatus.trim() || null,
      timings: c.timings.trim() || null,
    })),
    sections: form.sections.map((s) => ({
      id: s.id?.startsWith("default") ? undefined : s.id,
      title: s.title.trim() || null,
      description: s.description.trim() || null,
      questions: s.questions.map((q) => ({
        id: q.id,
        prompt: q.prompt.trim(),
        note: q.note.trim() || null,
        questionType: q.questionType,
        isRequired: q.isRequired,
        options: q.optionsText
          .split("\n")
          .map((o) => o.trim())
          .filter(Boolean),
        maxRating: Number(q.maxRating) || 5,
      })),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Question card                                                       */
/* ------------------------------------------------------------------ */

function QuestionCard({
  question,
  index,
  total,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  question: QuestionForm;
  index: number;
  total: number;
  onChange: (patch: Partial<QuestionForm>) => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const isSelect =
    question.questionType === "SINGLE_SELECT" || question.questionType === "MULTI_SELECT";
  const id = question.tempId;

  return (
    <div className="rounded-lg border bg-card p-3 shadow-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
          aria-hidden
        >
          {index + 1}
        </span>
        <Input
          id={`prompt-${id}`}
          aria-label={`Question ${index + 1}`}
          value={question.prompt}
          onChange={(e) => onChange({ prompt: e.target.value })}
          placeholder="Enter your question…"
          className="min-w-[200px] flex-1 basis-64"
        />
        <Select value={question.questionType} onValueChange={(v) => onChange({ questionType: v })}>
          <SelectTrigger className="w-40" aria-label="Answer type">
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
        <div className="flex items-center gap-2">
          <Switch
            id={`req-${id}`}
            checked={question.isRequired}
            onCheckedChange={(checked) => onChange({ isRequired: checked })}
          />
          <Label htmlFor={`req-${id}`} className="cursor-pointer text-sm font-normal">
            Required
          </Label>
        </div>
        <div className="ml-auto flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            aria-label="Move question up"
            title="Move up"
          >
            <ArrowUp />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            aria-label="Move question down"
            title="Move down"
          >
            <ArrowDown />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onDuplicate}
            aria-label="Duplicate question"
            title="Duplicate"
          >
            <Copy />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onRemove}
            aria-label="Remove question"
            title="Remove"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <div className="mt-2 space-y-2 sm:pl-9">
        <Input
          id={`note-${id}`}
          aria-label="Helper text"
          value={question.note}
          onChange={(e) => onChange({ note: e.target.value })}
          placeholder="Helper text shown under the question (optional)"
          className="h-8 text-sm"
        />

        {isSelect && (
          <div className="space-y-1">
            <Textarea
              id={`opts-${id}`}
              aria-label="Options, one per line"
              value={question.optionsText}
              onChange={(e) => onChange({ optionsText: e.target.value })}
              rows={3}
              placeholder={"Option 1\nOption 2\nOther"}
            />
            <p className="text-xs text-muted-foreground">
              One option per line. Add an option named “Other” to let people type their own answer.
            </p>
          </div>
        )}

        {question.questionType === "STAR_RATING" && (
          <div className="flex items-center gap-2">
            <Label htmlFor={`max-${id}`} className="text-sm font-normal text-muted-foreground">
              Maximum stars (1–10)
            </Label>
            <Input
              id={`max-${id}`}
              type="text"
              inputMode="numeric"
              value={question.maxRating}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") return onChange({ maxRating: "" });
                const parsed = parseInt(raw, 10);
                onChange({ maxRating: Number.isNaN(parsed) ? "" : parsed });
              }}
              className="h-8 w-20"
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Live preview                                                         */
/* ------------------------------------------------------------------ */

function FormPreview({ form }: { form: FormState }) {
  return (
    <div className="space-y-4 rounded-xl border bg-muted/40 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#b86a16]">
          Live preview
        </span>
        <Badge variant="outline">Read only</Badge>
      </div>
      <div className="space-y-2 rounded-lg border bg-card p-4">
        <h2 className="text-lg font-semibold text-foreground">{form.title || "Form heading"}</h2>
        {form.description && (
          <div
            className="text-sm leading-relaxed text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: form.description }}
          />
        )}
      </div>

      {form.sections.map((section, sIdx) => (
        <div key={section.tempId} className="space-y-4 rounded-lg border bg-card p-4">
          <div className="space-y-1 border-b pb-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#b86a16]">
              Section {sIdx + 1} of {form.sections.length}
            </span>
            <h3 className="text-sm font-semibold">{section.title || `Section ${sIdx + 1}`}</h3>
            {section.description && (
              <div
                className="text-xs text-muted-foreground [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: section.description }}
              />
            )}
          </div>
          {section.questions.map((q) => (
            <div key={q.tempId} className="space-y-2">
              <Label className="gap-0.5">
                {q.prompt || "Question…"}
                {q.isRequired && <span className="text-destructive">*</span>}
              </Label>
              {q.note && <p className="text-xs italic text-muted-foreground">{q.note}</p>}
              {q.questionType === "SHORT_ANSWER" && <Input disabled placeholder="Short answer" />}
              {q.questionType === "LONG_ANSWER" && <Textarea disabled placeholder="Long answer" />}
              {q.questionType === "DATE" && <Input type="date" disabled />}
              {q.questionType === "NUMBER" && <Input type="number" disabled placeholder="0" />}
              {q.questionType === "URL" && <Input disabled placeholder="https://…" />}
              {q.questionType === "STAR_RATING" && (
                <div className="flex gap-1">
                  {Array.from({ length: Math.min(Number(q.maxRating) || 5, 10) }).map((_, i) => (
                    <Star key={i} className="size-5 text-muted-foreground/40" />
                  ))}
                </div>
              )}
              {q.questionType === "SINGLE_SELECT" && (
                <RadioGroup disabled className="gap-2">
                  {q.optionsText
                    .split("\n")
                    .filter(Boolean)
                    .map((opt, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <RadioGroupItem value={opt} disabled id={`pv-${q.tempId}-${i}`} />
                        <Label htmlFor={`pv-${q.tempId}-${i}`} className="font-normal">
                          {opt}
                        </Label>
                      </div>
                    ))}
                </RadioGroup>
              )}
              {q.questionType === "MULTI_SELECT" && (
                <div className="space-y-2">
                  {q.optionsText
                    .split("\n")
                    .filter(Boolean)
                    .map((opt, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <Checkbox disabled id={`pv-${q.tempId}-${i}`} />
                        <Label htmlFor={`pv-${q.tempId}-${i}`} className="font-normal">
                          {opt}
                        </Label>
                      </div>
                    ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main form                                                            */
/* ------------------------------------------------------------------ */

export function CampaignForm({
  mode,
  campaignId,
}: {
  mode: "create" | "edit";
  campaignId?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initialCreateState);
  const [loading, setLoading] = useState(mode === "edit");
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("general");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [sectionToRemove, setSectionToRemove] = useState<string | null>(null);
  const snapshot = useRef<string>("");

  // Baseline for "unsaved changes" detection.
  useEffect(() => {
    if (mode === "create") snapshot.current = JSON.stringify(form);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dirty = useMemo(
    () => !loading && snapshot.current !== "" && JSON.stringify(form) !== snapshot.current,
    [form, loading],
  );

  // Load existing campaign for edit mode.
  useEffect(() => {
    if (mode !== "edit" || !campaignId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/campaigns/${campaignId}`);
        if (!res.ok) throw new Error("Failed to load details");
        const json = await res.json();
        if (!json.success) throw new Error("Failed to load details");
        const loaded: FormState = {
          title: json.campaign.title,
          description: json.campaign.description || "",
          thankYouMessage:
            json.campaign.thankYouMessage || "Thank you. Your response has been recorded.",
          allowMultipleSubmissions: json.campaign.allowMultipleSubmissions,
          sections: json.sections.map((s: CampaignSection) => ({
            id: s.id,
            tempId: s.id,
            title: s.title || "",
            description: s.description || "",
            questions: json.questions
              .filter((q: CampaignQuestion) => q.sectionId === s.id)
              .map((q: CampaignQuestion) => ({
                id: q.id,
                tempId: q.id,
                prompt: q.prompt,
                note: q.note || "",
                questionType: q.questionType,
                isRequired: q.isRequired,
                optionsText: (q.config?.options || []).join("\n"),
                maxRating: q.config?.maxRating || 5,
              })),
          })),
          contacts: json.contacts.map((c: CampaignContact) => ({
            id: c.id,
            tempId: c.id || crypto.randomUUID(),
            name: c.name,
            phoneNumber: c.phoneNumber || "",
            availabilityStatus: c.availabilityStatus || "",
            timings: c.timings || "",
          })),
        };
        if (cancelled) return;
        snapshot.current = JSON.stringify(loaded);
        setForm(loaded);
      } catch {
        if (!cancelled) {
          setLoadError(true);
          toast.error("Failed to load campaign structure.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, campaignId]);

  // Warn before closing the tab with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const goBack = useCallback(() => router.push("/dashboard/campaigns"), [router]);
  const requestLeave = () => (dirty ? setLeaveOpen(true) : goBack());

  /* ---- state helpers ---- */
  const patch = (p: Partial<FormState>) => setForm((prev) => ({ ...prev, ...p }));

  const updateSection = (tempId: string, p: Partial<SectionForm>) =>
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.tempId === tempId ? { ...s, ...p } : s)),
    }));

  const updateQuestions = (sectionTempId: string, fn: (qs: QuestionForm[]) => QuestionForm[]) =>
    setForm((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.tempId === sectionTempId ? { ...s, questions: fn(s.questions) } : s,
      ),
    }));

  const [scrollToSection, setScrollToSection] = useState<string | null>(null);
  useEffect(() => {
    if (!scrollToSection) return;
    document
      .getElementById(`section-${scrollToSection}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
    setScrollToSection(null);
  }, [scrollToSection]);

  const addSection = () => {
    const tempId = crypto.randomUUID();
    setForm((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        {
          tempId,
          title: `Section ${prev.sections.length + 1}`,
          description: "",
          questions: [],
        },
      ],
    }));
    setScrollToSection(tempId);
  };

  const removeSection = (tempId: string) =>
    setForm((prev) => ({ ...prev, sections: prev.sections.filter((s) => s.tempId !== tempId) }));

  const moveSection = (tempId: string, dir: -1 | 1) =>
    setForm((prev) => {
      const idx = prev.sections.findIndex((s) => s.tempId === tempId);
      return { ...prev, sections: moveItem(prev.sections, idx, idx + dir) };
    });

  const updateContact = (tempId: string, p: Partial<ContactForm>) =>
    setForm((prev) => ({
      ...prev,
      contacts: prev.contacts.map((c) => (c.tempId === tempId ? { ...c, ...p } : c)),
    }));

  /* ---- submit ---- */
  const handleSave = async () => {
    setError("");
    const problem = validate(form);
    if (problem) {
      setError(problem);
      toast.error(problem);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(mode === "create" ? "/api/campaigns" : `/api/campaigns/${campaignId}`, {
        method: mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildBody(form)),
      });
      const json = await getJsonOrError(
        res,
        mode === "create" ? "Failed to create campaign form." : "Failed to update campaign form.",
      );
      if (json.success) {
        snapshot.current = JSON.stringify(form);
        toast.success(
          mode === "create" ? "Campaign form created successfully!" : "Campaign form saved successfully!",
        );
        router.push("/dashboard/campaigns");
      }
    } catch (err: any) {
      const message = err?.message || "An unexpected error occurred.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const questionCount = form.sections.reduce((n, s) => n + s.questions.length, 0);

  if (loading) return <PageLoader />;

  if (loadError) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Couldn’t load this campaign"
        description="It may have been deleted, or there was a network problem."
        action={
          <Button variant="outline" onClick={goBack}>
            <ArrowLeft /> Back to campaigns
          </Button>
        }
      />
    );
  }

  return (
    <div>
      <div className="sticky top-14 z-20 -mx-4 -mt-4 mb-4 flex items-center gap-3 border-b bg-background/90 px-4 py-2.5 backdrop-blur sm:-mx-6 sm:-mt-5 sm:px-6 lg:-mx-8 lg:-mt-6 lg:px-8">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={requestLeave}
          aria-label="Back to campaigns"
          title="Back to campaigns"
        >
          <ArrowLeft />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-lg font-bold leading-tight text-[#1c1f4a] sm:text-xl">
            {mode === "create" ? "Create campaign form" : form.title || "Edit campaign form"}
          </h1>
          <p className="hidden truncate text-xs text-muted-foreground sm:block">
            {mode === "create"
              ? "Set up the form, add questions and preview it before saving."
              : "Update settings, re-arrange questions and sections, and manage support contacts."}
          </p>
        </div>
        {dirty && (
          <span className="hidden items-center gap-1.5 text-xs font-medium text-[#b86a16] md:flex">
            <span className="size-2 rounded-full bg-[#b86a16]" /> Unsaved changes
          </span>
        )}
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={requestLeave} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving}>
            {saving ? <Loader2 className="animate-spin" /> : <Save />}
            {mode === "create" ? "Create campaign" : "Save changes"}
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertCircle />
          <AlertTitle>Can’t save yet</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={setTab} className="gap-5">
        <TabsList className="h-auto w-full flex-wrap justify-start sm:w-fit">
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="builder">
            Questions
            <Badge variant="secondary" className="ml-1.5 px-1.5">
              {questionCount}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="contacts">
            Contacts
            <Badge variant="secondary" className="ml-1.5 px-1.5">
              {form.contacts.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>

        {/* ---------------- General ---------------- */}
        <TabsContent value="general">
          <Card>
            <CardHeader>
              <CardTitle>General settings</CardTitle>
              <CardDescription>
                What respondents see at the top of the form and after they submit.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-1.5">
                <Label htmlFor="title">
                  Form heading <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title"
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  placeholder="e.g. Volunteer registration 2026"
                  disabled={saving}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Description / instructions</Label>
                <RichDescriptionEditor
                  value={form.description}
                  onChange={(description) => patch({ description })}
                  placeholder="Description"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="thanks">Thank-you message</Label>
                <Input
                  id="thanks"
                  value={form.thankYouMessage}
                  onChange={(e) => patch({ thankYouMessage: e.target.value })}
                  disabled={saving}
                />
              </div>

              <div className="flex items-start justify-between gap-4 rounded-lg border bg-muted/40 p-4">
                <Label htmlFor="multi" className="cursor-pointer leading-snug">
                  Allow multiple submissions
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    Shows a “Submit another response” button after a response is sent.
                  </span>
                </Label>
                <Switch
                  id="multi"
                  checked={form.allowMultipleSubmissions}
                  onCheckedChange={(checked) => patch({ allowMultipleSubmissions: checked })}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- Builder ---------------- */}
        <TabsContent value="builder">
          <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_440px]">
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">
                  Use the arrows to re-arrange sections and questions. Responses and exports follow
                  this order.
                </p>
                <Button type="button" onClick={addSection}>
                  <Plus /> Add section
                </Button>
              </div>

              {form.sections.length === 0 && (
                <Card>
                  <EmptyState
                    icon={Plus}
                    title="No sections yet"
                    description="Add a section to start building your form."
                    action={
                      <Button type="button" onClick={addSection}>
                        <Plus /> Add section
                      </Button>
                    }
                  />
                </Card>
              )}

              {form.sections.map((section, sIdx) => (
                <Card
                  key={section.tempId}
                  id={`section-${section.tempId}`}
                  className="scroll-mt-32 gap-0 overflow-hidden py-0"
                >
                  <div className="flex flex-col gap-3 border-b bg-muted/50 p-4 sm:flex-row sm:items-start">
                    <Badge className="w-fit bg-[#b86a16] text-white">Section {sIdx + 1}</Badge>
                    <div className="grid flex-1 gap-3 md:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor={`st-${section.tempId}`}>Section title</Label>
                        <Input
                          id={`st-${section.tempId}`}
                          value={section.title}
                          onChange={(e) => updateSection(section.tempId, { title: e.target.value })}
                          placeholder="Section title"
                          className="bg-background"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor={`sd-${section.tempId}`}>
                          Description{" "}
                          <span className="font-normal text-muted-foreground">
                            (required if no questions)
                          </span>
                        </Label>
                        <Input
                          id={`sd-${section.tempId}`}
                          value={section.description}
                          onChange={(e) =>
                            updateSection(section.tempId, { description: e.target.value })
                          }
                          placeholder="Helper text for this section"
                          className="bg-background"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 sm:pt-6">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={sIdx === 0}
                        onClick={() => moveSection(section.tempId, -1)}
                        aria-label="Move section up"
                        title="Move section up"
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        disabled={sIdx === form.sections.length - 1}
                        onClick={() => moveSection(section.tempId, 1)}
                        aria-label="Move section down"
                        title="Move section down"
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          section.questions.length > 0
                            ? setSectionToRemove(section.tempId)
                            : removeSection(section.tempId)
                        }
                        aria-label="Remove section"
                        title="Remove section"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>

                  <CardContent className="space-y-4 p-4">
                    {section.questions.map((q, qIdx) => (
                      <QuestionCard
                        key={q.tempId}
                        question={q}
                        index={qIdx}
                        total={section.questions.length}
                        onChange={(p) =>
                          updateQuestions(section.tempId, (qs) =>
                            qs.map((x) => (x.tempId === q.tempId ? { ...x, ...p } : x)),
                          )
                        }
                        onMove={(dir) =>
                          updateQuestions(section.tempId, (qs) => moveItem(qs, qIdx, qIdx + dir))
                        }
                        onDuplicate={() =>
                          updateQuestions(section.tempId, (qs) => {
                            const copy = newQuestion({
                              prompt: q.prompt,
                              note: q.note,
                              questionType: q.questionType,
                              isRequired: q.isRequired,
                              optionsText: q.optionsText,
                              maxRating: q.maxRating,
                            });
                            const next = [...qs];
                            next.splice(qIdx + 1, 0, copy);
                            return next;
                          })
                        }
                        onRemove={() =>
                          updateQuestions(section.tempId, (qs) =>
                            qs.filter((x) => x.tempId !== q.tempId),
                          )
                        }
                      />
                    ))}

                    <Button
                      type="button"
                      variant="outline"
                      className="w-full border-dashed"
                      onClick={() => updateQuestions(section.tempId, (qs) => [...qs, newQuestion()])}
                    >
                      <Plus /> Add question
                    </Button>
                  </CardContent>
                </Card>
              ))}

              {form.sections.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-dashed"
                  onClick={addSection}
                >
                  <Plus /> Add section
                </Button>
              )}
            </div>

            <aside className="hidden 2xl:block">
              <div className="admin-scroll sticky top-32 max-h-[calc(100vh-9rem)] overflow-y-auto">
                <FormPreview form={form} />
              </div>
            </aside>
          </div>
        </TabsContent>

        {/* ---------------- Contacts ---------------- */}
        <TabsContent value="contacts">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                People respondents can contact for help with this form.
              </p>
              <Button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    contacts: [
                      ...prev.contacts,
                      {
                        tempId: crypto.randomUUID(),
                        name: "",
                        phoneNumber: "",
                        availabilityStatus: "Available",
                        timings: "9:00 AM - 6:00 PM",
                      },
                    ],
                  }))
                }
              >
                <Plus /> Add contact
              </Button>
            </div>

            {form.contacts.length === 0 ? (
              <div className="flex items-center gap-3 rounded-lg border border-dashed px-4 py-5 text-sm text-muted-foreground">
                <Phone className="size-4 shrink-0" />
                No support contacts yet. This is optional.
              </div>
            ) : (
              <Card className="gap-0 py-0">
                <div className="hidden gap-3 border-b bg-muted/50 px-4 py-2 text-xs font-medium text-muted-foreground lg:grid lg:grid-cols-[1.4fr_1fr_1fr_1fr_2rem]">
                  <span>Name</span>
                  <span>Phone number</span>
                  <span>Status</span>
                  <span>Timings</span>
                  <span className="sr-only">Remove</span>
                </div>
                <div className="divide-y">
                  {form.contacts.map((contact, cIdx) => (
                    <div
                      key={contact.tempId}
                      className="grid gap-2 px-4 py-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_2rem] lg:items-center lg:gap-3"
                    >
                      <Input
                        aria-label={`Contact ${cIdx + 1} name`}
                        placeholder="Name"
                        value={contact.name}
                        onChange={(e) => updateContact(contact.tempId, { name: e.target.value })}
                      />
                      <Input
                        aria-label={`Contact ${cIdx + 1} phone number`}
                        placeholder="Phone number"
                        value={contact.phoneNumber}
                        inputMode="tel"
                        onChange={(e) =>
                          updateContact(contact.tempId, { phoneNumber: e.target.value })
                        }
                      />
                      <Input
                        aria-label={`Contact ${cIdx + 1} status`}
                        placeholder="Status (e.g. Available)"
                        value={contact.availabilityStatus}
                        onChange={(e) =>
                          updateContact(contact.tempId, { availabilityStatus: e.target.value })
                        }
                      />
                      <Input
                        aria-label={`Contact ${cIdx + 1} timings`}
                        placeholder="Timings"
                        value={contact.timings}
                        onChange={(e) => updateContact(contact.tempId, { timings: e.target.value })}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove contact"
                        title="Remove contact"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            contacts: prev.contacts.filter((c) => c.tempId !== contact.tempId),
                          }))
                        }
                        className="justify-self-end text-destructive hover:bg-destructive/10 hover:text-destructive sm:col-span-2 lg:col-span-1"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </TabsContent>

        {/* ---------------- Preview ---------------- */}
        <TabsContent value="preview">
          <div className="mx-auto max-w-2xl">
            <FormPreview form={form} />
          </div>
        </TabsContent>
      </Tabs>

      {/* Discard confirm */}
      <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              You have changes that haven’t been saved. If you leave now they will be lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              onClick={goBack}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove section confirm */}
      <AlertDialog
        open={!!sectionToRemove}
        onOpenChange={(open) => !open && setSectionToRemove(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this section?</AlertDialogTitle>
            <AlertDialogDescription>
              The section and all of its questions will be removed when you save.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (sectionToRemove) removeSection(sectionToRemove);
                setSectionToRemove(null);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
