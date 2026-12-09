"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta } from "@/lib/pagination";
import { DatePicker } from "@/components/ui/date-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import { format } from "date-fns";
import { getJsonOrError } from "@/lib/utils";
import {
  Plus,
  Trash2,
  Edit2,
  Loader2,
  AlertCircle,
  Search,
  Link2,
  Bold,
  Italic,
  Underline,
  CalendarDays,
} from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";

type EventRow = {
  id: string;
  title: string;
  description: string;
  link: string | null;
  type: "event" | "update";
  isActive: boolean;
  eventDate: string;
  createdAt: string;
};

function EventsDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const typeFilter = searchParams.get("type") || "all";
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";
  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localType, setLocalType] = useState(typeFilter);
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startDateParam ? new Date(startDateParam) : undefined,
    to: endDateParam ? new Date(endDateParam) : undefined,
  });

  const pushParams = useCallback((params: URLSearchParams, replace = false) => {
    const url = `${pathname}?${params.toString()}`;
    if (replace) router.replace(url);
    else router.push(url);
  }, [pathname, router]);

  // Sync filters from URL
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalType(typeFilter);
    setLocalStatus(statusFilter);
    setDateRange({
      from: startDateParam ? new Date(startDateParam) : undefined,
      to: endDateParam ? new Date(endDateParam) : undefined,
    });
  }, [searchQuery, typeFilter, statusFilter, startDateParam, endDateParam]);

  // Data states
  const [eventsData, setEventsData] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Dialog / action states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventRow | null>(null);
  const [deleteEvent, setDeleteEvent] = useState<EventRow | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    link: "",
    type: "event" as "event" | "update",
    isActive: true,
    eventDate: undefined as Date | undefined,
  });

  const editorRef = useRef<HTMLDivElement>(null);

  // Active styles status tracker
  const [activeStyles, setActiveStyles] = useState({
    bold: false,
    italic: false,
    underline: false,
  });

  const checkActiveStyles = () => {
    if (typeof document !== "undefined") {
      setActiveStyles({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
      });
    }
  };

  // Keep description input synced
  const handleEditorInput = () => {
    if (editorRef.current) {
      setFormData((prev) => ({
        ...prev,
        description: editorRef.current!.innerHTML,
      }));
    }
  };

  // Format editor contents using browser document.execCommand
  const executeCommand = (command: string) => {
    if (typeof document !== "undefined") {
      document.execCommand(command, false);
      if (editorRef.current) {
        setFormData((prev) => ({
          ...prev,
          description: editorRef.current!.innerHTML,
        }));
      }
      checkActiveStyles();
    }
  };

  // Selection change listener for formatting buttons highlights
  useEffect(() => {
    const handleSelectionChange = () => {
      if (modalOpen && document.activeElement === editorRef.current) {
        checkActiveStyles();
      }
    };
    document.addEventListener("selectionchange", handleSelectionChange);
    return () => {
      document.removeEventListener("selectionchange", handleSelectionChange);
    };
  }, [modalOpen]);

  // Sync editor content editable value when dialog state changes
  useEffect(() => {
    if (modalOpen && editorRef.current) {
      editorRef.current.innerHTML = formData.description;
      checkActiveStyles();
    }
  }, [modalOpen]);

  // Fetch Events
  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const typePart = typeFilter !== "all" ? `&type=${typeFilter}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const datePart = startDateParam && endDateParam ? `&startDate=${startDateParam}&endDate=${endDateParam}` : "";
      
      const res = await fetch(
        `/api/events?page=${page}&limit=${limit}${searchPart}${typePart}${statusPart}${datePart}`
      );
      if (!res.ok) throw new Error("Failed to load events.");
      const json = await res.json();
      if (json.success) {
        setEventsData(json.data || []);
        if (json.pagination) {
          setPagination(json.pagination);
        }
      }
    } catch (err: any) {
      console.error(err);
      toast.error("Error loading events feed.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, typeFilter, statusFilter, startDateParam, endDateParam]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  useRealtime(["events"], fetchEvents);

  // Filter handlers
  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", "1");
    if (localSearch.trim()) params.set("search", localSearch.trim());
    else params.delete("search");

    if (localType !== "all") params.set("type", localType);
    else params.delete("type");

    if (localStatus !== "all") params.set("status", localStatus);
    else params.delete("status");

    if (dateRange?.from) {
      params.set("startDate", format(dateRange.from, "yyyy-MM-dd"));
    } else {
      params.delete("startDate");
    }
    if (dateRange?.to) {
      params.set("endDate", format(dateRange.to, "yyyy-MM-dd"));
    } else {
      params.delete("endDate");
    }

    pushParams(params);
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalType("all");
    setLocalStatus("all");
    setDateRange(undefined);
    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("limit", limit);
    pushParams(params);
  };

  const handleOpenAnnounce = () => {
    setEditingEvent(null);
    setFormData({
      title: "",
      description: "",
      link: "",
      type: "event",
      isActive: true,
      eventDate: new Date(),
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenEdit = (event: EventRow) => {
    setEditingEvent(event);
    setFormData({
      title: event.title,
      description: event.description,
      link: event.link || "",
      type: event.type,
      isActive: event.isActive,
      eventDate: new Date(event.eventDate),
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!formData.title.trim()) {
      setFormError("Title is required.");
      return;
    }
    if (!formData.description.trim() || formData.description === "<br>") {
      setFormError("Description is required.");
      return;
    }
    if (!formData.eventDate) {
      setFormError("Event date is required.");
      return;
    }

    setFormLoading(true);
    try {
      const url = editingEvent ? `/api/events/${editingEvent.id}` : "/api/events";
      const method = editingEvent ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title.trim(),
          description: formData.description.trim(),
          link: formData.link.trim() || null,
          type: formData.type,
          isActive: formData.isActive,
          eventDate: formData.eventDate.toISOString(),
        }),
      });

      const json = await getJsonOrError(res, editingEvent ? "Failed to update record." : "Failed to create record.");

      toast.success(editingEvent ? "Event/Update updated successfully!" : "Event/Update published successfully!");
      setModalOpen(false);
      setEditingEvent(null);
      fetchEvents();
    } catch (err: any) {
      setFormError(err.message || "An unexpected error occurred.");
    } finally {
      setFormLoading(false);
    }
  };

  const handleToggleStatus = async (event: EventRow) => {
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !event.isActive }),
      });
      if (!res.ok) throw new Error();
      toast.success(`Event status marked as ${!event.isActive ? "Active" : "Inactive"}`);
      fetchEvents();
    } catch {
      toast.error("Failed to update status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteEvent) return;
    try {
      const res = await fetch(`/api/events/${deleteEvent.id}`, { method: "DELETE" });
      const json = await getJsonOrError(res, "Failed to delete record.");
      toast.success("Event/Update deleted successfully.");
      fetchEvents();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete record.");
    } finally {
      setDeleteEvent(null);
    }
  };

  const hasFilters =
    !!searchQuery || typeFilter !== "all" || statusFilter !== "all" || !!startDateParam || !!endDateParam;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  const typeBadge = (event: EventRow) => (
    <StatusBadge tone={event.type === "event" ? "warning" : "info"} className="capitalize">
      {event.type}
    </StatusBadge>
  );

  const statusToggle = (event: EventRow) => (
    <button
      type="button"
      onClick={() => handleToggleStatus(event)}
      title={event.isActive ? "Click to mark inactive" : "Click to mark active"}
      className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <StatusBadge tone={event.isActive ? "success" : "neutral"}>
        {event.isActive ? "Active" : "Inactive"}
      </StatusBadge>
    </button>
  );

  const linkEl = (event: EventRow) =>
    event.link && (
      <a
        href={event.link}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <Link2 className="size-3" /> View URL
      </a>
    );

  const actionButtons = (event: EventRow) => (
    <div className="inline-flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEdit(event)}
        aria-label="Edit event"
        title="Edit"
      >
        <Edit2 />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDeleteEvent(event)}
        aria-label="Delete event"
        title="Delete"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  const styleBtn = (active: boolean, last = false) =>
    `p-2 cursor-pointer transition-colors ${last ? "" : "border-r"} ${
      active ? "bg-[#1c1f4a] text-white" : "text-foreground hover:bg-muted"
    }`;

  return (
    <div className="w-full">
      <style>{`
        .rich-editor:empty:before {
          content: attr(data-placeholder);
          color: var(--muted-foreground);
          display: block;
        }
      `}</style>

      <PageHeader
        title="Events & Updates"
        description="Publish site updates and announcement events. Format descriptions with bold, italic, and underline."
        actions={
          <Button onClick={handleOpenAnnounce}>
            <Plus /> Create Event/Update
          </Button>
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="flex flex-col gap-3 lg:flex-row lg:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search events"
              placeholder="Search by title or description…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localType} onValueChange={setLocalType}>
            <SelectTrigger className="w-full lg:w-40" aria-label="Filter by type">
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="event">Event</SelectItem>
              <SelectItem value="update">Update</SelectItem>
            </SelectContent>
          </Select>
          <div className="w-full lg:w-56">
            <DateRangePicker value={dateRange} onChange={setDateRange} />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full lg:w-40" aria-label="Filter by status">
              <SelectValue placeholder="All status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="inactive">Inactive</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={handleClearFilters}>
              Clear
            </Button>
            <Button type="submit" className="flex-1 lg:flex-none">
              <Search /> Search
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : eventsData.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarDays}
            title={hasFilters ? "No matching events or updates" : "No events or updates yet"}
            description={
              hasFilters
                ? "Try resetting filters or create a new announcement."
                : "Create an event or update to publish it on the public page."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenAnnounce}>
                  <Plus /> Create Event/Update
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-1/3 px-4">Title &amp; Type</TableHead>
                  <TableHead className="w-1/3">Description Preview</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {eventsData.map((event) => (
                  <TableRow key={event.id}>
                    <TableCell className="whitespace-normal px-4 py-3">
                      <p className="text-sm font-medium">{event.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {typeBadge(event)}
                        {linkEl(event)}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal text-sm text-muted-foreground">
                      <p
                        className="line-clamp-2 max-w-[320px]"
                        dangerouslySetInnerHTML={{ __html: event.description }}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(event.eventDate)}
                    </TableCell>
                    <TableCell>{statusToggle(event)}</TableCell>
                    <TableCell className="pr-4 text-right">{actionButtons(event)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {eventsData.map((event) => (
              <Card key={event.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {typeBadge(event)}
                    {statusToggle(event)}
                  </div>
                  {actionButtons(event)}
                </div>
                <p className="text-sm font-medium">{event.title}</p>
                <p
                  className="line-clamp-3 text-sm text-muted-foreground"
                  dangerouslySetInnerHTML={{ __html: event.description }}
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">{formatDate(event.eventDate)}</p>
                  {linkEl(event)}
                </div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditingEvent(null);
        }}
      >
        <DialogContent className="sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>{editingEvent ? "Edit Event/Update" : "Publish Event/Update"}</DialogTitle>
            <DialogDescription>
              {editingEvent
                ? "Update the details of this announcement."
                : "Publish a new event or update to the public page."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="eventTitle">
                Title <span className="text-destructive">*</span>
              </Label>
              <Input
                id="eventTitle"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                placeholder="Enter title…"
                required
                disabled={formLoading}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="eventType">
                  Announcement Type <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formData.type}
                  onValueChange={(val) => setFormData({ ...formData, type: val as "event" | "update" })}
                  disabled={formLoading}
                >
                  <SelectTrigger id="eventType" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="event">Event</SelectItem>
                    <SelectItem value="update">Update</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="block">
                  Date <span className="text-destructive">*</span>
                </Label>
                <DatePicker
                  value={formData.eventDate}
                  onChange={(d) => setFormData({ ...formData, eventDate: d })}
                  disabled={formLoading}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="eventLink">External Link (Optional)</Label>
              <Input
                id="eventLink"
                value={formData.link}
                onChange={(e) => setFormData({ ...formData, link: e.target.value })}
                placeholder="https://example.com/details…"
                disabled={formLoading}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="eventDescription">
                  Description <span className="text-destructive">*</span>
                </Label>
                <div className="inline-flex items-center overflow-hidden rounded-md border bg-background">
                  <button
                    type="button"
                    onClick={() => executeCommand("bold")}
                    className={styleBtn(activeStyles.bold)}
                    title="Bold"
                    aria-label="Bold"
                  >
                    <Bold className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => executeCommand("italic")}
                    className={styleBtn(activeStyles.italic)}
                    title="Italic"
                    aria-label="Italic"
                  >
                    <Italic className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => executeCommand("underline")}
                    className={styleBtn(activeStyles.underline, true)}
                    title="Underline"
                    aria-label="Underline"
                  >
                    <Underline className="size-3.5" />
                  </button>
                </div>
              </div>

              <div
                id="eventDescription"
                ref={editorRef}
                contentEditable={!formLoading}
                onInput={handleEditorInput}
                onKeyUp={checkActiveStyles}
                onMouseUp={checkActiveStyles}
                onFocus={checkActiveStyles}
                data-placeholder="Enter description text here. Select text and format…"
                style={{ minHeight: "150px" }}
                className="rich-editor w-full overflow-y-auto rounded-md border border-input bg-background p-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              />
            </div>

            <div className="flex items-center gap-2">
              <Checkbox
                id="eventIsActive"
                checked={formData.isActive}
                onCheckedChange={(checked) => setFormData({ ...formData, isActive: !!checked })}
                disabled={formLoading}
              />
              <Label htmlFor="eventIsActive" className="cursor-pointer">
                Show announcement on public page
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setModalOpen(false);
                  setEditingEvent(null);
                }}
                disabled={formLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="animate-spin" />}
                {editingEvent ? "Save Changes" : "Publish Announcement"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteEvent}
        onOpenChange={(open) => !open && setDeleteEvent(null)}
        tone="destructive"
        title="Delete this event?"
        description={
          deleteEvent
            ? `"${deleteEvent.title}" will be permanently deleted. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function EventsDashboardPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <EventsDashboardContent />
    </Suspense>
  );
}
