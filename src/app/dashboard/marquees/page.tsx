"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  Suspense,
} from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta } from "@/lib/pagination";
import { DatePicker } from "@/components/ui/date-picker";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import { format } from "date-fns";
import {
  Volume2,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  Search,
  ExternalLink,
  Bold,
  Italic,
  Underline,
  Clock,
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
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

interface MarqueeRow {
  id: string;
  title: string;
  content: string;
  link: string | null;
  linkText: string | null;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  createdAt: string;
  updatedAt: string;
}

function MarqueesDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";
  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startDateParam ? new Date(startDateParam) : undefined,
    to: endDateParam ? new Date(endDateParam) : undefined,
  });

  const pushParams = useCallback(
    (params: URLSearchParams, replace = false) => {
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router],
  );

  // Sync filters from URL
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
    setDateRange({
      from: startDateParam ? new Date(startDateParam) : undefined,
      to: endDateParam ? new Date(endDateParam) : undefined,
    });
  }, [searchQuery, statusFilter, startDateParam, endDateParam]);

  // Data states
  const [marquees, setMarquees] = useState<MarqueeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const isInitialLoadRef = useRef(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Modal states
  const [modalOpen, setModalOpen] = useState(false);
  const [editingMarquee, setEditingMarquee] = useState<MarqueeRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MarqueeRow | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [toggleLoadingId, setToggleLoadingId] = useState<string | null>(null);

  // Form states
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    link: "",
    linkText: "",
    isActive: false,
    startDate: undefined as Date | undefined,
    endDate: undefined as Date | undefined,
  });

  // Visual Editor ref & styling
  const editorRef = useRef<HTMLDivElement>(null);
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

  const handleEditorInput = () => {
    if (editorRef.current) {
      setFormData((prev) => ({
        ...prev,
        content: editorRef.current!.innerHTML,
      }));
    }
  };

  const executeCommand = (command: string) => {
    if (typeof document !== "undefined") {
      document.execCommand(command, false);
      handleEditorInput();
      checkActiveStyles();
    }
  };

  useEffect(() => {
    if (modalOpen && editorRef.current) {
      editorRef.current.innerHTML = formData.content || "";
      checkActiveStyles();
    }
  }, [modalOpen]);

  // Fetch Marquees (silent = true prevents full table unmount/flashing)
  const fetchMarquees = useCallback(
    async (silent = false) => {
      try {
        if (!silent && isInitialLoadRef.current) {
          setLoading(true);
        }
        const searchPart = searchQuery
          ? `&search=${encodeURIComponent(searchQuery)}`
          : "";
        const statusPart =
          statusFilter !== "all" ? `&status=${statusFilter}` : "";
        const datePart =
          startDateParam && endDateParam
            ? `&startDate=${startDateParam}&endDate=${endDateParam}`
            : "";

        const res = await fetch(
          `/api/marquees?page=${page}&limit=${limit}${searchPart}${statusPart}${datePart}`,
        );
        if (!res.ok) throw new Error("Failed to load marquees");
        const json = await res.json();
        setMarquees(json.data || []);
        if (json.pagination) {
          setPagination(json.pagination);
        }
      } catch (err: any) {
        toast.error(err.message || "Failed to load marquees");
      } finally {
        setLoading(false);
        isInitialLoadRef.current = false;
      }
    },
    [page, limit, searchQuery, statusFilter, startDateParam, endDateParam],
  );

  useEffect(() => {
    fetchMarquees();
  }, [fetchMarquees]);

  // Realtime updates (silent refresh in place)
  useRealtime(["marquees"], () => {
    fetchMarquees(true);
  });

  // Apply filters handler
  const handleApplyFilters = () => {
    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("limit", limit);

    if (localSearch.trim()) params.set("search", localSearch.trim());
    if (localStatus !== "all") params.set("status", localStatus);

    if (dateRange?.from) {
      params.set("startDate", format(dateRange.from, "yyyy-MM-dd"));
    }
    if (dateRange?.to) {
      params.set("endDate", format(dateRange.to, "yyyy-MM-dd"));
    }

    pushParams(params);
  };

  // Clear all filters handler
  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");
    setDateRange(undefined);

    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("limit", limit);
    pushParams(params);
  };

  // Open Add Dialog
  const handleOpenAdd = () => {
    setEditingMarquee(null);
    setFormData({
      title: "",
      content: "",
      link: "",
      linkText: "",
      isActive: false,
      startDate: undefined,
      endDate: undefined,
    });
    if (editorRef.current) {
      editorRef.current.innerHTML = "";
    }
    setModalOpen(true);
  };

  // Open Edit Dialog
  const handleOpenEdit = (item: MarqueeRow) => {
    setEditingMarquee(item);
    setFormData({
      title: item.title,
      content: item.content,
      link: item.link || "",
      linkText: item.linkText || "",
      isActive: item.isActive,
      startDate: item.startDate ? new Date(item.startDate) : undefined,
      endDate: item.endDate ? new Date(item.endDate) : undefined,
    });
    if (editorRef.current) {
      editorRef.current.innerHTML = item.content;
    }
    setModalOpen(true);
  };

  // Toggle Active directly from table
  const handleToggleActive = async (item: MarqueeRow) => {
    const newActive = !item.isActive;
    // Optimistic UI update so table doesn't flicker or reload
    setMarquees((prev) =>
      prev.map((m) =>
        m.id === item.id
          ? { ...m, isActive: newActive }
          : newActive
            ? { ...m, isActive: false }
            : m,
      ),
    );

    try {
      setToggleLoadingId(item.id);

      const res = await fetch(`/api/marquees/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: newActive }),
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Failed to update status");
      }

      toast.success(
        newActive
          ? `"${item.title}" is now the active header marquee!`
          : `"${item.title}" is now inactive.`,
      );
      fetchMarquees(true);
    } catch (err: any) {
      toast.error(err.message || "Could not update status");
      // Revert optimistic update on error
      fetchMarquees(true);
    } finally {
      setToggleLoadingId(null);
    }
  };

  // Save Form
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.title.trim()) {
      toast.error("Please enter a title for the announcement.");
      return;
    }

    if (!formData.content.trim() || formData.content === "<p><br></p>") {
      toast.error("Please enter content for the marquee.");
      return;
    }

    setFormLoading(true);

    try {
      const payload = {
        title: formData.title.trim(),
        content: formData.content.trim(),
        link: formData.link.trim() || null,
        linkText: formData.linkText.trim() || null,
        isActive: formData.isActive,
        startDate: formData.startDate ? formData.startDate.toISOString() : null,
        endDate: formData.endDate ? formData.endDate.toISOString() : null,
      };

      const url = editingMarquee
        ? `/api/marquees/${editingMarquee.id}`
        : "/api/marquees";
      const method = editingMarquee ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to save marquee announcement.");
      }

      toast.success(
        editingMarquee
          ? "Marquee announcement updated successfully!"
          : "Marquee announcement created successfully!",
      );
      setModalOpen(false);
      fetchMarquees(true);
    } catch (err: any) {
      toast.error(err.message || "An error occurred while saving.");
    } finally {
      setFormLoading(false);
    }
  };

  // Delete
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    const targetId = deleteTarget.id;
    // Optimistically remove from state immediately
    setMarquees((prev) => prev.filter((m) => m.id !== targetId));
    setDeleteTarget(null);

    try {
      const res = await fetch(`/api/marquees/${targetId}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || "Failed to delete marquee.");
      }

      toast.success("Marquee deleted successfully.");
      fetchMarquees(true);
    } catch (err: any) {
      toast.error(err.message || "Could not delete marquee.");
      fetchMarquees(true);
    }
  };

  // Date validity helper
  const isDateExpired = (endDateStr: string | null) => {
    if (!endDateStr) return false;
    const endDay = new Date(endDateStr);
    endDay.setHours(23, 59, 59, 999);
    return new Date().getTime() > endDay.getTime();
  };

  const hasFilters =
    !!searchQuery || statusFilter !== "all" || !!startDateParam || !!endDateParam;

  const richTextClass =
    "[&_strong]:font-semibold [&_b]:font-semibold [&_em]:italic [&_i]:italic [&_u]:underline [&_a]:text-[#b86a16] [&_a]:underline";

  const linkChip = (item: MarqueeRow) =>
    item.link ? (
      <a
        href={item.link}
        target={item.link.startsWith("http") ? "_blank" : undefined}
        rel={item.link.startsWith("http") ? "noopener noreferrer" : undefined}
        className="inline-flex items-center gap-1 text-sm font-medium text-[#b86a16] underline-offset-2 hover:underline"
      >
        {item.linkText || "Learn More"}
        <ExternalLink className="size-3" />
      </a>
    ) : (
      <span className="text-sm text-muted-foreground">—</span>
    );

  const schedule = (item: MarqueeRow) => {
    const expired = isDateExpired(item.endDate);
    return item.startDate || item.endDate ? (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="inline-flex items-center gap-1 text-sm">
          <Clock className="size-3.5 text-muted-foreground" />
          {item.startDate ? format(new Date(item.startDate), "dd MMM yyyy") : "Now"}
          {" → "}
          {item.endDate ? format(new Date(item.endDate), "dd MMM yyyy") : "Indefinite"}
        </span>
        {expired && <StatusBadge tone="danger">Expired</StatusBadge>}
      </div>
    ) : (
      <span className="text-sm text-muted-foreground">Until inactive</span>
    );
  };

  const liveStatus = (item: MarqueeRow) => (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge tone={item.isActive ? "success" : "neutral"}>
        {item.isActive ? "Active live" : "Inactive"}
      </StatusBadge>
      <Button
        type="button"
        variant="link"
        size="sm"
        disabled={toggleLoadingId === item.id}
        onClick={() => handleToggleActive(item)}
        className="h-auto p-0 text-xs text-[#b86a16]"
      >
        {toggleLoadingId === item.id ? (
          <Loader2 className="animate-spin" />
        ) : item.isActive ? (
          "Deactivate"
        ) : (
          "Set active"
        )}
      </Button>
    </div>
  );

  const rowActions = (item: MarqueeRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEdit(item)}
        aria-label="Edit marquee"
        title="Edit marquee"
      >
        <Pencil />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDeleteTarget(item)}
        aria-label="Delete marquee"
        title="Delete marquee"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  const toolbarButton = (
    command: "bold" | "italic" | "underline",
    label: string,
    Icon: React.ComponentType<{ className?: string }>,
  ) => (
    <Button
      type="button"
      variant={activeStyles[command] ? "default" : "outline"}
      size="icon-sm"
      onClick={() => executeCommand(command)}
      aria-label={label}
      aria-pressed={activeStyles[command]}
      title={label}
    >
      <Icon />
    </Button>
  );

  return (
    <div className="w-full">
      <PageHeader
        title="Header Marquee Announcements"
        description="Announcement banners that scroll under the website header. Only one marquee can be active at a time."
        actions={
          <Button onClick={handleOpenAdd}>
            <Plus /> Create marquee
          </Button>
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="flex flex-col gap-3 md:flex-row md:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search marquees"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search by title, content or link…"
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full md:w-44" aria-label="Filter by status">
              <SelectValue placeholder="All status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All status</SelectItem>
              <SelectItem value="active">Active only</SelectItem>
              <SelectItem value="inactive">Inactive only</SelectItem>
            </SelectContent>
          </Select>
          <div className="w-full md:w-56">
            <DateRangePicker value={dateRange} onChange={setDateRange} />
          </div>
          <div className="flex gap-2">
            {hasFilters && (
              <Button type="button" variant="ghost" onClick={handleClearFilters}>
                Clear
              </Button>
            )}
            <Button type="submit" className="flex-1 md:flex-none">
              <Search /> Search
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : marquees.length === 0 ? (
        <Card>
          <EmptyState
            icon={Volume2}
            title={hasFilters ? "No matching marquees" : "No marquee announcements yet"}
            description={
              hasFilters
                ? "Try adjusting your search or filters."
                : "Create an announcement banner to broadcast messages or updates under the main header."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenAdd}>
                  <Plus /> Create marquee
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
                  <TableHead className="px-4">Title</TableHead>
                  <TableHead>Content</TableHead>
                  <TableHead>Link</TableHead>
                  <TableHead>Schedule</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {marquees.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="px-4 py-3 align-top">
                      <div className="text-sm font-medium">{item.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {format(new Date(item.createdAt), "dd MMM yyyy")}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-sm align-top">
                      <div
                        className={`line-clamp-2 text-sm text-muted-foreground ${richTextClass}`}
                        dangerouslySetInnerHTML={{ __html: item.content }}
                      />
                    </TableCell>
                    <TableCell className="align-top">{linkChip(item)}</TableCell>
                    <TableCell className="align-top">{schedule(item)}</TableCell>
                    <TableCell className="align-top">{liveStatus(item)}</TableCell>
                    <TableCell className="pr-4 text-right align-top">
                      {rowActions(item)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {marquees.map((item) => (
              <Card key={item.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {format(new Date(item.createdAt), "dd MMM yyyy")}
                    </p>
                  </div>
                  {rowActions(item)}
                </div>
                <div
                  className={`line-clamp-3 text-sm text-muted-foreground ${richTextClass}`}
                  dangerouslySetInnerHTML={{ __html: item.content }}
                />
                {item.link && <div>{linkChip(item)}</div>}
                <div>{schedule(item)}</div>
                <div>{liveStatus(item)}</div>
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
          if (!open) setEditingMarquee(null);
        }}
      >
        <DialogContent className="sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle>
              {editingMarquee ? "Edit marquee announcement" : "Create marquee announcement"}
            </DialogTitle>
            <DialogDescription>
              Shown as a scrolling banner under the website header.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mq-title">Title tag / category</Label>
              <Input
                id="mq-title"
                required
                placeholder="e.g. Announcement, Upcoming Retreat, Workshop Update"
                value={formData.title}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, title: e.target.value }))
                }
              />
              <p className="text-xs text-muted-foreground">
                Displayed as a high-contrast badge at the beginning of each loop.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="mq-content">Announcement content</Label>
                <div className="inline-flex items-center gap-1">
                  {toolbarButton("bold", "Bold", Bold)}
                  {toolbarButton("italic", "Italic", Italic)}
                  {toolbarButton("underline", "Underline", Underline)}
                </div>
              </div>

              <div
                id="mq-content"
                ref={editorRef}
                contentEditable
                onInput={handleEditorInput}
                onKeyUp={checkActiveStyles}
                onMouseUp={checkActiveStyles}
                className="max-h-[130px] min-h-[80px] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-input bg-background p-3 text-sm leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_b]:font-bold [&_strong]:font-bold [&_i]:italic [&_em]:italic [&_u]:underline"
              />
              <p className="text-xs text-muted-foreground">
                Format with bold, italic and underline. An action link can be added below.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="mq-link">Action link (URL)</Label>
                <Input
                  id="mq-link"
                  placeholder="e.g. /offerings#retreats or https://…"
                  value={formData.link}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, link: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mq-link-text">Link text</Label>
                <Input
                  id="mq-link-text"
                  placeholder="e.g. Register Now, Explore Offerings"
                  value={formData.linkText}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      linkText: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="block">Start date (optional)</Label>
                <DatePicker
                  value={formData.startDate}
                  onChange={(d) =>
                    setFormData((prev) => ({ ...prev, startDate: d }))
                  }
                  placeholder="Start immediately"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="block">End after date (optional)</Label>
                <DatePicker
                  value={formData.endDate}
                  onChange={(d) =>
                    setFormData((prev) => ({ ...prev, endDate: d }))
                  }
                  placeholder="No expiration"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 rounded-md border p-3">
              <div className="space-y-0.5">
                <Label htmlFor="mq-active" className="cursor-pointer">
                  Set as active header banner
                </Label>
                <p className="text-xs text-muted-foreground">
                  Only one marquee is live at a time. Enabling this deactivates
                  other active marquees.
                </p>
              </div>
              <Checkbox
                id="mq-active"
                checked={formData.isActive}
                onCheckedChange={(checked) =>
                  setFormData((prev) => ({ ...prev, isActive: !!checked }))
                }
                className="shrink-0 cursor-pointer"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="animate-spin" />}
                {formLoading
                  ? "Saving…"
                  : editingMarquee
                    ? "Update marquee"
                    : "Create marquee"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        tone="destructive"
        title="Delete this marquee?"
        description={
          <>
            &quot;{deleteTarget?.title}&quot; will be permanently deleted. If it is
            currently live, it stops displaying across the website immediately.
          </>
        }
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function MarqueesDashboardPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <MarqueesDashboardContent />
    </Suspense>
  );
}
