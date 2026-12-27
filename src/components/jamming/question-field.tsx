"use client";

import { format } from "date-fns";
import { Star } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import type { JammingQuestionView } from "@/lib/jamming/shared";
import { sanitizeNumberInput } from "@/lib/utils";

export const inputClass = "h-11 rounded-xl border-[#e8dcc4] bg-white text-sm";

const isOther = (option: string) => option.trim().toLowerCase() === "other";

export function QuestionField({
  question,
  value,
  error,
  onChange,
}: {
  question: JammingQuestionView;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}) {
  const id = `q-${question.id}`;
  const options = question.config.options ?? [];
  const text = typeof value === "string" ? value : "";
  const chosen = Array.isArray(value) ? (value as string[]) : text ? [text] : [];
  const multi = question.questionType === "MULTI_SELECT";
  const matches = (item: string, option: string) => item === option || (isOther(option) && item.startsWith(`${option}: `));

  const toggle = (option: string) => {
    if (!multi) return onChange(option);
    const on = chosen.some((item) => matches(item, option));
    onChange(on ? chosen.filter((item) => !matches(item, option)) : [...chosen, option]);
  };

  return (
    <fieldset className="space-y-1.5" data-invalid={error ? "" : undefined}>
      <legend className="sr-only">{question.prompt}</legend>
      <label htmlFor={id} className="block text-sm font-semibold text-[#1c1f4a]">
        {question.prompt}
        {question.isRequired && <span className="text-[#c0463a]"> *</span>}
      </label>
      {question.note && <p className="text-xs italic text-[#5a5e7a]">{question.note}</p>}

      {question.questionType === "SHORT_ANSWER" && (
        <Input id={id} className={inputClass} placeholder="Type your answer" maxLength={500} required={question.isRequired} value={text} onChange={(e) => onChange(e.target.value)} />
      )}
      {question.questionType === "LONG_ANSWER" && (
        <textarea
          id={id}
          rows={4}
          placeholder="Type your answer"
          maxLength={2000}
          required={question.isRequired}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-xl border border-[#e8dcc4] bg-white p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#b86a16]/40"
        />
      )}
      {question.questionType === "NUMBER" && (
        <Input id={id} className={inputClass} inputMode="decimal" placeholder="Enter a number" required={question.isRequired} value={String(value ?? "")} onChange={(e) => onChange(sanitizeNumberInput(e.target.value))} />
      )}
      {question.questionType === "EMAIL" && (
        <Input id={id} type="email" className={inputClass} placeholder="you@example.com" autoComplete="email" maxLength={150} required={question.isRequired} value={text} onChange={(e) => onChange(e.target.value)} />
      )}
      {question.questionType === "URL" && (
        <Input id={id} type="url" className={inputClass} placeholder="https://example.com" required={question.isRequired} value={text} onChange={(e) => onChange(e.target.value)} />
      )}
      {question.questionType === "DATE" && (
        <DatePicker
          placeholder="Pick a date"
          value={text ? new Date(`${text}T00:00:00`) : undefined}
          onChange={(date) => onChange(date ? format(date, "yyyy-MM-dd") : "")}
        />
      )}
      {question.questionType === "STAR_RATING" && (
        <div className="flex flex-wrap gap-1" id={id}>
          {Array.from({ length: question.config.maxRating ?? 5 }, (_, i) => i + 1).map((star) => (
            <button
              key={star}
              type="button"
              aria-label={`${star} stars`}
              aria-pressed={Number(value) === star}
              onClick={() => onChange(star)}
              className="rounded-full p-1.5"
            >
              <Star className={`size-6 ${Number(value) >= star ? "fill-[#e8962e] text-[#e8962e]" : "text-[#c9c3b4]"}`} />
            </button>
          ))}
        </div>
      )}
      {(question.questionType === "SINGLE_SELECT" || multi) && (
        <div className="space-y-2" id={id}>
          {options.map((option) => {
            const picked = chosen.find((item) => matches(item, option));
            return (
              <div key={option}>
                <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm transition ${picked ? "border-[#b86a16] bg-[#fdf0dc]" : "border-[#e8dcc4] bg-white"}`}>
                  <input
                    type={multi ? "checkbox" : "radio"}
                    name={id}
                    checked={!!picked}
                    onChange={() => toggle(option)}
                    className="size-4 accent-[#b86a16]"
                  />
                  {option}
                </label>
                {picked && isOther(option) && (
                  <Input
                    className={`${inputClass} mt-2`}
                    placeholder="Please tell us"
                    aria-label={`${question.prompt}: other`}
                    maxLength={200}
                    value={picked.startsWith(`${option}: `) ? picked.slice(option.length + 2) : ""}
                    onChange={(e) => {
                      const next = e.target.value ? `${option}: ${e.target.value}` : option;
                      onChange(multi ? chosen.map((item) => (matches(item, option) ? next : item)) : next);
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      {error && <p role="alert" className="text-xs font-medium text-[#b13b2f]">{error}</p>}
    </fieldset>
  );
}
