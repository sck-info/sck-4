"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MessageCircle, Users } from "lucide-react";
import { toast } from "sonner";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ExportButton } from "@/components/dashboard/export-button";
import { FilterBar, FilterField } from "@/components/dashboard/filter-bar";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { StatusBadge, type StatusTone } from "@/components/dashboard/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { exportTabularData, type ExportCell, type ExportFormat } from "@/lib/export";
import { formatDateTime, formatPrice } from "@/lib/jamming/shared";
import type { PaginationMeta } from "@/lib/pagination";
import { errorMessage, getJsonOrError } from "@/lib/utils";

type Attempt = {
  id: string;
  status: "STARTED" | "PAID" | "FAILED" | "DISMISSED" | "EXPIRED";
  amountPaise: number;
  startedAt: string;
  endedAt: string | null;
  failureReason: string | null;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  method: string | null;
  refundStatus: "NONE" | "PENDING" | "REFUNDED";
  refundReference: string | null;
  refundedAt: string | null;
};

type Question = { id: string; jammingId: string; prompt: string; removed: boolean };

type Person = {
  id: string;
  jammingId: string;
  reference: string;
  name: string;
  email: string | null;
  phone: string;
  status: "LEAD" | "PARTICIPANT" | "CANCELLED";
  amountPaise: number | null;
  answers: { questionId: string; prompt: string; value: unknown }[];
  confirmedAt: string | null;
  createdAt: string;
  updatedAt: string;
  jammingTitle: string;
  attempts: Attempt[];
};

const ATTEMPT_LABEL: Record<Attempt["status"], string> = {
  STARTED: "In progress",
  PAID: "Paid",
  FAILED: "Failed",
  DISMISSED: "Closed the window",
  EXPIRED: "Left without finishing",
};

const PERSON_TONE: Record<Person["status"], StatusTone> = { LEAD: "warning", PARTICIPANT: "success", CANCELLED: "danger" };
const PERSON_LABEL: Record<Person["status"], string> = { LEAD: "Lead", PARTICIPANT: "Confirmed", CANCELLED: "Cancelled" };

const answerText = (value: unknown) =>
  Array.isArray(value) ? value.join(", ") : value === null || value === undefined ? "" : String(value);

/** Public input ends up in spreadsheets: stop a cell being read as a formula. */
const safeCell = (value: ExportCell): ExportCell =>
  typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;

const answerTo = (p: Person, questionId: string) => p.answers.find((a) => a.questionId === questionId)?.value;

const unpaidAttempts = (p: Person) => p.attempts.filter((a) => a.status !== "PAID" && a.status !== "STARTED");
const refundOf = (p: Person) =>
  p.attempts.find((a) => a.refundStatus === "PENDING") ?? p.attempts.find((a) => a.refundStatus === "REFUNDED");

function View({ type }: { type: "participant" | "lead" }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const jammingId = searchParams.get("jammingId") ?? "all";
  const refund = searchParams.get("refund") ?? "all";
  const isLead = type === "lead";
  const title = isLead ? "Jamming leads" : "Participants";

  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [rows, setRows] = useState<Person[] | null>(null);
  const [jammings, setJammings] = useState<{ id: string; title: string }[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [openId, setOpenId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<Person | null>(null);
  const [reference, setReference] = useState("");
  const [exporting, setExporting] = useState(false);
  const selected = rows?.find((r) => r.id === openId) ?? null;

  const load = useCallback(async () => {
    try {
      const data = await getJsonOrError(
        await fetch(`/api/jammings/registrations?type=${type}&${query}`),
        "Failed to load",
      );
      setRows(data.data);
      setJammings(data.jammings);
      setQuestions(data.questions);
      setPagination(data.pagination);
    } catch (err) {
      toast.error(errorMessage(err));
      setRows((current) => current ?? []);
    }
  }, [query, type]);

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(["jamming_registrations", "jamming_payments"], load);

  const filter = (next: Record<string, string>) => {
    const params = new URLSearchParams(query);
    params.set("page", "1");
    for (const [key, value] of Object.entries({ search, jammingId, refund, ...next })) {
      if (value.trim() && value !== "all") params.set(key, value.trim());
      else params.delete(key);
    }
    router.push(`${pathname}?${params}`);
  };

  const act = async (person: Person, body: Record<string, unknown>, message?: string) => {
    try {
      const data = await getJsonOrError(
        await fetch(`/api/jammings/registrations/${person.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        "That did not work",
      );
      if (body.action === "check") {
        if (data.found) toast.success(data.outcome === "confirmed" ? "Payment found: confirmed." : "Payment found: refund needed.");
        else toast.info("Razorpay shows no successful payment.");
      } else toast.success(message ?? "Done.");
      setReference("");
      void load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const download = async (format: ExportFormat, what: "people" | "attempts") => {
    setExporting(true);
    try {
      const params = new URLSearchParams(query);
      params.set("all", "true");
      const data = await getJsonOrError(await fetch(`/api/jammings/registrations?type=${type}&${params}`), "Export failed");
      const people: Person[] = data.data;

      let headers: string[];
      let rows: ExportCell[][];
      if (what === "attempts") {
        headers = ["Jamming", "Reference", "Name", "Mobile", "Started", "Ended", "Result", "Amount (₹)", "Reason", "Payment id", "Refund"];
        rows = people.flatMap((p) =>
          p.attempts.map((a) => [
            p.jammingTitle, p.reference, p.name, p.phone, formatDateTime(a.startedAt), formatDateTime(a.endedAt),
            ATTEMPT_LABEL[a.status], a.amountPaise / 100, a.failureReason ?? "", a.razorpayPaymentId ?? "",
            a.refundStatus === "NONE" ? "" : a.refundStatus,
          ]),
        );
      } else {
        // One column per question, filled or empty for every person
        const asked: Question[] = data.questions;
        const columns = [...new Set(asked.map((q) => q.prompt))];
        headers = ["Jamming", "Reference", "Name", "Mobile", "Email", "Status", "Amount (₹)", "Registered", "Confirmed", "Unpaid tries", "Refund", "Refund reference", ...columns];
        rows = people.map((p) => {
          const r = refundOf(p);
          return [
            p.jammingTitle, p.reference, p.name, p.phone, p.email ?? "", PERSON_LABEL[p.status],
            p.amountPaise === null ? "" : p.amountPaise / 100, formatDateTime(p.createdAt),
            p.confirmedAt ? formatDateTime(p.confirmedAt) : "", unpaidAttempts(p).length,
            r?.refundStatus ?? "", r?.refundReference ?? "",
            ...columns.map((prompt) => {
              const q = asked.find((item) => item.jammingId === p.jammingId && item.prompt === prompt);
              return q ? answerText(answerTo(p, q.id)) : "";
            }),
          ];
        });
      }
      exportTabularData({
        format,
        filename: `jamming-${what === "attempts" ? "payment-attempts" : `${type}s`}`,
        headers: headers.map((h) => String(safeCell(h))),
        rows: rows.map((row) => row.map(safeCell)),
      });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={isLead ? "Filled the form but have not paid." : "Confirmed bookings, cancellations and refunds."}
        actions={
          <>
            <ExportButton onExport={(f) => download(f, "people")} loading={exporting} disabled={!rows?.length} />
            <ExportButton label="Payment attempts" onExport={(f) => download(f, "attempts")} loading={exporting} disabled={!rows?.length} />
          </>
        }
      />

      <FilterBar onApply={() => filter({})} onClear={() => { setSearch(""); router.push(pathname); }}>
        <FilterField kind="search" label="Search" htmlFor="people-search">
          <Input id="people-search" placeholder="Name, mobile, email or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
        </FilterField>
        <FilterField label="Jamming">
          <Select value={jammingId} onValueChange={(v) => filter({ jammingId: v })}>
            <SelectTrigger className="w-full" aria-label="Jamming"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All jammings</SelectItem>
              {jammings.map((j) => <SelectItem key={j.id} value={j.id}>{j.title}</SelectItem>)}
            </SelectContent>
          </Select>
        </FilterField>
        {!isLead && (
          <FilterField label="Refund">
            <Select value={refund} onValueChange={(v) => filter({ refund: v })}>
              <SelectTrigger className="w-full" aria-label="Refund"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="PENDING">Refund pending</SelectItem>
                <SelectItem value="REFUNDED">Refunded</SelectItem>
              </SelectContent>
            </Select>
          </FilterField>
        )}
      </FilterBar>

      {rows === null ? (
        <PageLoader rows={5} />
      ) : rows.length === 0 ? (
        <Card><EmptyState icon={Users} title={isLead ? "No leads yet" : "No participants yet"} /></Card>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {rows.map((p) => {
            const tries = unpaidAttempts(p).length;
            const r = refundOf(p);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => { setReference(""); setOpenId(p.id); }}
                className="flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-muted/40 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">+{p.phone}{p.email ? ` · ${p.email}` : ""}</span>
                  <span className="block truncate text-xs text-muted-foreground">{p.jammingTitle}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs">
                  {tries > 0 && <span className="text-[#9a5610]">{tries} unpaid {tries === 1 ? "try" : "tries"}</span>}
                  {r && <StatusBadge tone={r.refundStatus === "PENDING" ? "danger" : "info"}>{r.refundStatus === "PENDING" ? "Refund pending" : "Refunded"}</StatusBadge>}
                  <StatusBadge tone={PERSON_TONE[p.status]}>{PERSON_LABEL[p.status]}</StatusBadge>
                  <span className="text-muted-foreground">{formatDateTime(p.confirmedAt ?? p.updatedAt)}</span>
                </span>
              </button>
            );
          })}
        </Card>
      )}

      <TablePaginationFooter pagination={pagination} />

      <Dialog open={!!selected} onOpenChange={(open) => !open && setOpenId(null)}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          {selected && (
            <div className="space-y-4">
              <DialogHeader>
                <DialogTitle>{selected.name}</DialogTitle>
                <DialogDescription>{selected.jammingTitle} · {selected.reference}</DialogDescription>
              </DialogHeader>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">Mobile</dt>
                <dd>
                  +{selected.phone}{" "}
                  <a href={`https://wa.me/${selected.phone}`} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-1 text-[#3f7a4d] underline">
                    <MessageCircle className="size-3.5" /> WhatsApp
                  </a>
                </dd>
                <dt className="text-muted-foreground">Email</dt><dd className="break-all">{selected.email || "-"}</dd>
                {selected.amountPaise !== null && <><dt className="text-muted-foreground">Paid</dt><dd>{formatPrice(selected.amountPaise)}</dd></>}
                {questions
                  .filter((q) => q.jammingId === selected.jammingId)
                  .map((q) => (
                    <div key={q.id} className="contents">
                      <dt className="text-muted-foreground">
                        {q.prompt}
                        {q.removed && " (removed)"}
                      </dt>
                      <dd className="whitespace-pre-wrap break-words">{answerText(answerTo(selected, q.id)) || "-"}</dd>
                    </div>
                  ))}
              </dl>

              <div>
                <h3 className="mb-2 text-sm font-semibold">Payment tries ({selected.attempts.length})</h3>
                {selected.attempts.length === 0 && <p className="text-xs text-muted-foreground">No payment was started.</p>}
                <ul className="space-y-2">
                  {selected.attempts.map((a) => (
                    <li key={a.id} className="rounded-lg border p-3 text-xs">
                      <p className="font-medium">{ATTEMPT_LABEL[a.status]} · {formatPrice(a.amountPaise)}</p>
                      <p className="text-muted-foreground">{formatDateTime(a.startedAt)}{a.failureReason ? ` · ${a.failureReason}` : ""}</p>
                      {a.razorpayPaymentId && <p className="text-muted-foreground">{a.razorpayPaymentId}{a.method ? ` (${a.method})` : ""}</p>}
                      {a.refundStatus === "REFUNDED" && (
                        <p className="text-[#365f96]">Refunded {formatDateTime(a.refundedAt)}{a.refundReference ? ` · ${a.refundReference}` : ""}</p>
                      )}
                      {a.refundStatus === "PENDING" && (
                        <div className="mt-2 space-y-2">
                          <p className="font-medium text-[#b13b2f]">Refund pending. Pay it yourself, then record it here.</p>
                          <div className="flex gap-2">
                            <Input placeholder="Reference (optional)" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
                            <Button size="sm" onClick={() => void act(selected, { action: "refunded", paymentId: a.id, reference }, "Marked as refunded.")}>
                              Mark refunded
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                {selected.attempts.some((a) => a.status !== "PAID" && a.razorpayOrderId) && (
                  <Button variant="outline" size="sm" onClick={() => void act(selected, { action: "check" })}>
                    Check with Razorpay
                  </Button>
                )}
                {selected.status === "PARTICIPANT" && (
                  <Button variant="outline" size="sm" className="text-destructive" onClick={() => { setCancelling(selected); setOpenId(null); }}>
                    Cancel this booking
                  </Button>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(open) => !open && setCancelling(null)}
        tone="destructive"
        title={`Cancel ${cancelling?.name}'s booking?`}
        description="The seat becomes free. A paid amount is listed as refund pending; no money is sent by the site."
        confirmLabel="Cancel booking"
        cancelLabel="Keep it"
        onConfirm={async () => {
          if (cancelling) await act(cancelling, { action: "cancel" }, "Booking cancelled.");
        }}
      />
    </div>
  );
}

export function RegistrationsView({ type }: { type: "participant" | "lead" }) {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <View type={type} />
    </Suspense>
  );
}
