"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Ban,
  Copy,
  CopyPlus,
  ExternalLink,
  MoreHorizontal,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  Sheet,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { EmptyState } from "@/components/dashboard/empty-state";
import { FilterBar, FilterField } from "@/components/dashboard/filter-bar";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { SheetDialog } from "@/components/dashboard/jamming/sheet-dialog";
import { StatusBadge } from "@/components/dashboard/status-badge";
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
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import {
  STATUS_LABEL,
  STATUS_TONE,
  formatDateTime,
  formatPrice,
  jammingPath,
  type JammingStatus,
} from "@/lib/jamming/shared";
import type { PaginationMeta } from "@/lib/pagination";
import { errorMessage, getJsonOrError } from "@/lib/utils";

type Row = {
  id: string;
  slug: string;
  title: string;
  venue: string | null;
  status: JammingStatus;
  displayStatus: JammingStatus;
  eventStartsAt: string;
  pricePaise: number;
  slots: number | null;
  booked: number;
  leads: number;
  collectedPaise: number;
  refundsPending: number;
  messagesPending: number;
  messagesFailed: number;
};

function JammingList() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const status = searchParams.get("status") ?? "all";

  const [search, setSearch] = useState(searchParams.get("search") ?? "");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pagination, setPagination] = useState<PaginationMeta>({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [paymentsReady, setPaymentsReady] = useState(true);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const [notify, setNotify] = useState(true);
  const [sheetFor, setSheetFor] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await getJsonOrError(await fetch(`/api/jammings?${query}`), "Failed to load jammings");
      setRows(data.data);
      setPagination(data.pagination);
      setPaymentsReady(data.paymentsConfigured);
    } catch (err) {
      toast.error(errorMessage(err));
      setRows((current) => current ?? []);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(["jammings", "jamming_registrations", "jamming_payments", "jamming_messages"], load);

  const filter = (next: { search?: string; status?: string }) => {
    const params = new URLSearchParams(query);
    const values = { search, status, ...next };
    params.set("page", "1");
    if (values.search.trim()) params.set("search", values.search.trim());
    else params.delete("search");
    if (values.status !== "all") params.set("status", values.status);
    else params.delete("status");
    router.push(`${pathname}?${params}`);
  };

  const act = async (row: Row, action: string, message: string, extra: object = {}) => {
    try {
      const data = await getJsonOrError(
        await fetch(`/api/jammings/${row.id}/actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action, ...extra }),
        }),
        "That did not work",
      );
      toast.success(message);
      if (action === "duplicate") router.push(`/dashboard/jamming/${data.id}/edit`);
      else void load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    if (!deleting) return;
    try {
      await getJsonOrError(await fetch(`/api/jammings/${deleting.id}`, { method: "DELETE" }), "Failed to delete");
      toast.success("Deleted.");
      void load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const copyLink = async (slug: string) => {
    await navigator.clipboard.writeText(`${window.location.origin}${jammingPath(slug)}`);
    toast.success("Link copied.");
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bhajan Jammings"
        description="Create a jamming, share its link and follow who is coming."
        actions={
          <Button asChild>
            <Link href="/dashboard/jamming/new">
              <Plus /> New jamming
            </Link>
          </Button>
        }
      />

      {!paymentsReady && (
        <p className="rounded-lg border border-[#e8962e]/40 bg-[#fdf0dc] px-4 py-3 text-sm text-[#9a5610]">
          Razorpay keys are not set, so paid jammings cannot take payments yet. Free jammings work.
        </p>
      )}

      <FilterBar onApply={() => filter({})} onClear={() => { setSearch(""); router.push(pathname); }}>
        <FilterField kind="search" label="Search" htmlFor="jamming-search">
          <Input id="jamming-search" placeholder="Search by title" value={search} onChange={(e) => setSearch(e.target.value)} />
        </FilterField>
        <FilterField label="Status">
          <Select value={status} onValueChange={(v) => filter({ status: v })}>
            <SelectTrigger className="w-full" aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              {Object.entries(STATUS_LABEL)
                .filter(([value]) => value !== "DRAFT")
                .map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </FilterField>
      </FilterBar>

      {rows === null ? (
        <PageLoader rows={4} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState icon={Music} title="No jammings here yet" description="Create one and share its link." />
        </Card>
      ) : (
        <div className="space-y-3">
          {rows.map((row) => (
            <Card key={row.id} className="gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/dashboard/jamming/${row.id}/edit`} className="font-semibold hover:text-[#b86a16]">
                      {row.title}
                    </Link>
                    <StatusBadge tone={STATUS_TONE[row.displayStatus]}>{STATUS_LABEL[row.displayStatus]}</StatusBadge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(row.eventStartsAt)} · {formatPrice(row.pricePaise)}
                    {row.venue ? ` · ${row.venue}` : ""}
                  </p>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.title}`}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem asChild>
                      <Link href={`/dashboard/jamming/participants?jammingId=${row.id}`}><Users /> Participants</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href={`/dashboard/jamming/leads?jammingId=${row.id}`}><Users /> Leads</Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href={jammingPath(row.slug)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink /> {row.status === "DRAFT" ? "Preview" : "Open page"}
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void act(row, "duplicate", "Duplicated. Check the dates.")}>
                      <CopyPlus /> Duplicate
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {row.status !== "CANCELLED" && row.status !== "DRAFT" && (
                      <DropdownMenuItem onSelect={() => { setNotify(true); setCancelling(row); }}>
                        <Ban /> Cancel jamming
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem className="text-destructive" onSelect={() => setDeleting(row)}>
                      <Trash2 /> Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
                <span><strong>{row.booked}</strong>{row.slots !== null && ` / ${row.slots}`} booked</span>
                <span><strong>{row.leads}</strong> leads</span>
                <span><strong>{row.collectedPaise ? formatPrice(row.collectedPaise) : "₹0"}</strong> collected</span>
                {row.refundsPending > 0 && (
                  <Link href={`/dashboard/jamming/participants?jammingId=${row.id}&refund=PENDING`} className="font-medium text-[#b13b2f] underline">
                    {row.refundsPending} refunds pending
                  </Link>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {row.status === "DRAFT" && (
                  <Button size="sm" onClick={() => void act(row, "publish", "Published. The link is live.")}>
                    <Play /> Publish
                  </Button>
                )}
                {["SCHEDULED", "ACTIVE", "FULL"].includes(row.displayStatus) && (
                  <Button size="sm" variant="outline" onClick={() => void act(row, "pause", "Paused.")}>
                    <Pause /> Pause
                  </Button>
                )}
                {row.status === "PAUSED" && (
                  <Button size="sm" onClick={() => void act(row, "resume", "Registrations resumed.")}>
                    <Play /> Resume
                  </Button>
                )}
                {row.status !== "CANCELLED" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/dashboard/jamming/${row.id}/edit`}><Pencil /> Edit</Link>
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => void copyLink(row.slug)}>
                  <Copy /> Copy link
                </Button>
                <Button size="sm" variant="outline" onClick={() => setSheetFor(row)}>
                  <Sheet /> Google Sheet
                </Button>
                {(row.messagesPending > 0 || row.messagesFailed > 0) && (
                  <Button size="sm" variant="outline" onClick={() => void act(row, "send-messages", "Sending messages…")}>
                    <Send /> Send WhatsApp ({row.messagesPending} waiting, {row.messagesFailed} failed)
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      <TablePaginationFooter pagination={pagination} />

      {sheetFor && <SheetDialog jamming={sheetFor} onClose={() => setSheetFor(null)} />}

      <AlertDialog open={!!cancelling} onOpenChange={(open) => !open && setCancelling(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel “{cancelling?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              {cancelling?.booked
                ? `${cancelling.booked} people are booked and ${formatPrice(cancelling.collectedPaise) === "Free" ? "nothing" : formatPrice(cancelling.collectedPaise)} is to be refunded. Refunds are paid by you; they will be listed as pending. `
                : "Nobody is booked yet. "}
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {!!cancelling?.booked && (
            <label className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm">
              Send participants a WhatsApp message
              <Switch checked={notify} onCheckedChange={setNotify} />
            </label>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => cancelling && void act(cancelling, "cancel", "Jamming cancelled.", { notify: notify && cancelling.booked > 0 })}
            >
              Cancel jamming
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        tone="destructive"
        title={`Delete “${deleting?.title}”?`}
        description="Only a jamming nobody has registered for can be deleted."
        confirmLabel="Delete"
        onConfirm={remove}
      />
    </div>
  );
}

export default function JammingPage() {
  return (
    <Suspense fallback={<PageLoader rows={4} />}>
      <JammingList />
    </Suspense>
  );
}
