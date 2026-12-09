"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useRealtime } from "@/hooks/useRealtime";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { toast } from "sonner";
import {
  Loader2,
  Calendar as CalendarIcon,
  Trash2,
  Play,
  CheckCircle,
  Clock,
  Plus,
  Search,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

interface ScheduledMessage {
  id: string;
  message: string;
  scheduledDate: string;
  isSent: boolean;
  sentAt: string | null;
  createdAt: string;
}

function ScheduledMessagesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination & filter parameters
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);

  const pushParams = useCallback((params: URLSearchParams, replace = false) => {
    const url = `${pathname}?${params.toString()}`;
    if (replace) router.replace(url);
    else router.push(url);
  }, [pathname, router]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    if (!params.has("page")) {
      params.set("page", "1");
      changed = true;
    }
    if (!params.has("limit")) {
      params.set("limit", "25");
      changed = true;
    }
    if (changed) {
      pushParams(params, true);
    }
  }, [searchParams, pushParams]);

  // Sync local inputs when URL search parameters change
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
  }, [searchQuery, statusFilter]);

  // Data states
  const [scheduledList, setScheduledList] = useState<ScheduledMessage[]>([]);
  const isInitialLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [error, setError] = useState("");

  // Scheduling states
  const [message, setMessage] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [selectedDateObj, setSelectedDateObj] = useState<Date | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  // Dialog state
  const [modalOpen, setModalOpen] = useState(false);
  const [actionId, setActionId] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState(false);
  const [runConfirmOpen, setRunConfirmOpen] = useState(false);

  // Fetch scheduled messages
  const fetchScheduled = useCallback(async () => {
    try {
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(
        `/api/communication/scheduled?page=${page}&limit=${limit}${searchPart}${statusPart}`,
      );
      if (!res.ok) {
        throw new Error("Failed to load scheduled messages.");
      }
      const result = await res.json();
      setScheduledList(result.data || []);
      setPagination(result.pagination || {
        page: Number(page),
        limit: Number(limit),
        total: 0,
        totalPages: 1,
      });
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to load scheduled messages.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchScheduled();
  }, [fetchScheduled]);

  // Real-time synchronization
  useRealtime(["scheduled_messages"], () => {
    console.log("[Realtime Trigger] Scheduled messages modified, refetching...");
    fetchScheduled();
  });

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", localSearch.trim());
    params.set("status", localStatus);
    params.set("page", "1");
    pushParams(params);
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");

    const params = new URLSearchParams(searchParams.toString());
    params.set("search", "");
    params.set("status", "all");
    params.set("page", "1");
    pushParams(params);
  };

  const handleOpenCreate = () => {
    setMessage("");
    setScheduledDate("");
    setSelectedDateObj(undefined);
    setModalOpen(true);
  };

  const handleDateChange = (date: Date | undefined) => {
    if (date) {
      const yyyy = date.getFullYear();
      const mm = String(date.getMonth() + 1).padStart(2, "0");
      const dd = String(date.getDate()).padStart(2, "0");
      setScheduledDate(`${yyyy}-${mm}-${dd}`);
      setSelectedDateObj(date);
    } else {
      setScheduledDate("");
      setSelectedDateObj(undefined);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast.error("Please enter message content template.");
      return;
    }
    if (!scheduledDate) {
      toast.error("Please pick a scheduled dispatch date.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/communication/scheduled", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message.trim(),
          scheduledDate,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to schedule broadcast message.");
      }

      toast.success("Broadcast message scheduled successfully!");
      setModalOpen(false);
      fetchScheduled();
    } catch (err: any) {
      toast.error(err.message || "Failed to save broadcast schedule.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelMessage = async () => {
    if (!actionId) return;
    try {
      const res = await fetch(`/api/communication/scheduled/${actionId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to cancel scheduled message.");
      }

      toast.success("Scheduled message cancelled successfully!");
      fetchScheduled();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to cancel scheduled message.");
    } finally {
      setActionId(null);
    }
  };

  const handleForceRunCron = async () => {
    setRunningCron(true);
    try {
      const res = await fetch("/api/cron/scheduled-messages?force=true");
      if (!res.ok) throw new Error("Failed to trigger dispatches");
      const json = await res.json();
      
      const processed = json.processedCount || 0;
      const dispatched = json.dispatchedMessagesCount || 0;
      
      toast.success(`Dispatches complete! Processed ${processed} queue dispatches and sent ${dispatched} messages to all active seekers.`);
      fetchScheduled();
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to run today's scheduled dispatches.");
    } finally {
      setRunningCron(false);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  const statusBadge = (msg: ScheduledMessage) =>
    msg.isSent ? (
      <StatusBadge tone="success">
        <CheckCircle className="size-3" /> Dispatched
      </StatusBadge>
    ) : (
      <StatusBadge tone="warning">
        <Clock className="size-3" /> Pending
      </StatusBadge>
    );

  const dispatchTime = (msg: ScheduledMessage) =>
    msg.isSent && msg.sentAt
      ? new Date(msg.sentAt).toLocaleString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })
      : "6:00 AM (scheduled)";

  const cancelButton = (msg: ScheduledMessage) =>
    !msg.isSent && (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setActionId(msg.id)}
        aria-label="Cancel scheduled broadcast"
        title="Cancel broadcast"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    );

  return (
    <div className="w-full">
      <PageHeader
        title="Scheduled WhatsApp Messages"
        description="Write a message and pick a date. It is sent to all active seekers automatically at 6:00 AM IST that day."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => setRunConfirmOpen(true)}
              disabled={runningCron}
            >
              {runningCron ? <Loader2 className="animate-spin" /> : <Play />}
              {runningCron ? "Running…" : "Run today's messages now"}
            </Button>
            <Button onClick={handleOpenCreate}>
              <Plus /> Create schedule
            </Button>
          </>
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search messages"
              placeholder="Search message text…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
              <SelectValue placeholder="All broadcasts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All broadcasts</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="sent">Dispatched</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            {hasFilters && (
              <Button type="button" variant="ghost" onClick={handleClearFilters}>
                Clear
              </Button>
            )}
            <Button type="submit" className="flex-1 sm:flex-none">
              <Search /> Search
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : scheduledList.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarIcon}
            title={hasFilters ? "No matching broadcasts" : "Nothing scheduled yet"}
            description={
              hasFilters
                ? "Try adjusting your search or status filter."
                : "Create a schedule to send a message to all active seekers on a chosen date."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenCreate}>
                  <Plus /> Create schedule
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={pagination} variant="top" />

          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Message</TableHead>
                  <TableHead>Send date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {scheduledList.map((msg) => (
                  <TableRow key={msg.id}>
                    <TableCell className="max-w-md whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed">
                      {msg.message}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm font-medium">
                      {msg.scheduledDate}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {dispatchTime(msg)}
                    </TableCell>
                    <TableCell>{statusBadge(msg)}</TableCell>
                    <TableCell className="pr-4 text-right">{cancelButton(msg)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {scheduledList.map((msg) => (
              <Card key={msg.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  {statusBadge(msg)}
                  {cancelButton(msg)}
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.message}</p>
                <p className="text-xs text-muted-foreground">
                  {msg.scheduledDate} · {dispatchTime(msg)}
                </p>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Schedule a broadcast</DialogTitle>
            <DialogDescription>
              Sent to all active seekers at 6:00 AM IST on the date you pick.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="block">Send date</Label>
              <DatePicker
                value={selectedDateObj}
                onChange={handleDateChange}
                disabled={submitting}
                placeholder="Pick a date"
                disabledDates={(d) => {
                  const today = new Date();
                  today.setHours(0, 0, 0, 0);
                  return d < today;
                }}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="messageContent">Message</Label>
              <Textarea
                id="messageContent"
                rows={6}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
                placeholder="Write the message to send to all active seekers…"
                required
              />
              <p className="text-right text-xs text-muted-foreground">
                {message.length} characters
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="animate-spin" />}
                Schedule broadcast
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!actionId}
        onOpenChange={(open) => !open && setActionId(null)}
        tone="destructive"
        title="Cancel this broadcast?"
        description="It will be removed from the dispatch queue and won't be sent."
        cancelLabel="Keep it"
        confirmLabel="Cancel broadcast"
        onConfirm={handleCancelMessage}
      />

      <ConfirmDialog
        open={runConfirmOpen}
        onOpenChange={setRunConfirmOpen}
        tone="warning"
        icon={Play}
        title="Run today's messages now?"
        description="Every message scheduled for today is sent to all active seekers immediately."
        confirmLabel="Run now"
        onConfirm={() => {
          setRunConfirmOpen(false);
          void handleForceRunCron();
        }}
      />
    </div>
  );
}

export default function ScheduledMessagesPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <ScheduledMessagesContent />
    </Suspense>
  );
}
