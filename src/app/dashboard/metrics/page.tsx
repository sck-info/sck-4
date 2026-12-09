"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  Suspense,
  useRef,
} from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  TrendingUp,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Search,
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
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

type MetricRow = {
  id: string;
  num: string;
  label: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

function MetricsCrudPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL parameters
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);

  const pushParams = useCallback(
    (params: URLSearchParams, replace = false) => {
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router],
  );

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    if (!params.has("page")) {
      params.set("page", "1");
      changed = true;
    }
    if (!params.has("limit")) {
      params.set("limit", String(DEFAULT_PAGE_LIMIT));
      changed = true;
    }
    if (changed) {
      pushParams(params, true);
    }
  }, [searchParams, pushParams]);

  // Sync local inputs when URL filter parameters change
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
  }, [searchQuery, statusFilter]);

  const [metricsList, setMetricsList] = useState<MetricRow[]>([]);
  const isInitialLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [error, setError] = useState("");

  // Delete State
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  // Form State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    num: "",
    label: "",
    sortOrder: 0,
    isActive: true,
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  // Fetch all metrics
  const fetchMetrics = useCallback(async () => {
    try {
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery
        ? `&search=${encodeURIComponent(searchQuery)}`
        : "";
      const statusPart =
        statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(
        `/api/metrics?all=true&page=${page}&limit=${limit}${searchPart}${statusPart}`,
      );
      if (!res.ok) {
        throw new Error("Failed to load metrics data.");
      }
      const result = await res.json();
      setMetricsList(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to load metrics.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchMetrics();
  }, [fetchMetrics]);

  useRealtime(["metrics"], () => {
    fetchMetrics();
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
    setEditingId(null);
    setFormError("");
    // Autofill max display order + 10 logic
    const maxVal = metricsList.reduce(
      (max, m) => (m.sortOrder > max ? m.sortOrder : max),
      0,
    );
    setFormData({
      num: "",
      label: "",
      sortOrder: maxVal + 10,
      isActive: true,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (metric: MetricRow) => {
    setEditingId(metric.id);
    setFormError("");
    setFormData({
      num: metric.num,
      label: metric.label,
      sortOrder: metric.sortOrder,
      isActive: metric.isActive,
    });
    setModalOpen(true);
  };

  const handleOpenDelete = (id: string) => {
    setDeletingId(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/metrics/${deletingId}`, {
        method: "DELETE",
      });
      const data = await getJsonOrError(res, "Failed to delete metric.");
      toast.success("Metric deleted successfully!");
      setDeleteDialogOpen(false);
      fetchMetrics();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This metric cannot be deleted because it is still referenced by other active components.");
      } else {
        toast.error(err.message || "Failed to delete metric.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (metric: MetricRow) => {
    try {
      const res = await fetch(`/api/metrics/${metric.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          num: metric.num,
          label: metric.label,
          sortOrder: metric.sortOrder,
          isActive: !metric.isActive,
        }),
      });

      const data = await getJsonOrError(res, "Failed to toggle status.");

      toast.success(
        metric.isActive
          ? "Metric deactivated successfully!"
          : "Metric activated successfully!",
      );
      fetchMetrics();
    } catch (err: any) {
      toast.error(err.message || "Failed to toggle status.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError("");

    if (!formData.num.trim() || !formData.label.trim()) {
      setFormError("Metric figure/value and label description are required.");
      setFormLoading(false);
      return;
    }

    try {
      const url = editingId ? `/api/metrics/${editingId}` : "/api/metrics";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await getJsonOrError(res, "Failed to save metric");

      toast.success(
        editingId
          ? "Metric updated successfully!"
          : "Metric created successfully!",
      );
      setModalOpen(false);
      fetchMetrics();
    } catch (err: any) {
      setFormError(err.message || "An error occurred.");
      toast.error(err.message || "Failed to save metric.");
    } finally {
      setFormLoading(false);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  const statusToggle = (metric: MetricRow) => (
    <button
      type="button"
      onClick={() => handleToggleActive(metric)}
      title={metric.isActive ? "Click to deactivate" : "Click to activate"}
      className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <StatusBadge tone={metric.isActive ? "success" : "neutral"}>
        {metric.isActive ? "Active" : "Inactive"}
      </StatusBadge>
    </button>
  );

  const rowActions = (metric: MetricRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEdit(metric)}
        aria-label="Edit metric"
        title="Edit"
      >
        <Pencil />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenDelete(metric.id)}
        aria-label="Delete metric"
        title="Delete"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  return (
    <div className="w-full">
      <PageHeader
        title="Impact Metrics"
        description="Live stats (e.g. years of experience, sessions done) shown on the homepage."
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus /> Create metric
          </Button>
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
              aria-label="Search metrics"
              placeholder="Search by label or value…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
              <SelectValue placeholder="All metrics" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All metrics</SelectItem>
              <SelectItem value="active">Active only</SelectItem>
              <SelectItem value="inactive">Inactive only</SelectItem>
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
      ) : metricsList.length === 0 ? (
        <Card>
          <EmptyState
            icon={TrendingUp}
            title={hasFilters ? "No matching metrics" : "No metrics yet"}
            description={
              hasFilters
                ? "Try adjusting your search or status filter."
                : "Create a metric to show a live stat on the homepage."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenCreate}>
                  <Plus /> Create metric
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
                  <TableHead className="px-4">Figure / value</TableHead>
                  <TableHead>Label</TableHead>
                  <TableHead>Order weight</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metricsList.map((metric) => (
                  <TableRow
                    key={metric.id}
                    className={!metric.isActive ? "opacity-70" : undefined}
                  >
                    <TableCell className="px-4 py-3 text-sm font-semibold text-[#b86a16]">
                      {metric.num}
                    </TableCell>
                    <TableCell className="text-sm">{metric.label}</TableCell>
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {metric.sortOrder}
                    </TableCell>
                    <TableCell>{statusToggle(metric)}</TableCell>
                    <TableCell className="pr-4 text-right">{rowActions(metric)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {metricsList.map((metric) => (
              <Card
                key={metric.id}
                className={`gap-3 p-4 ${!metric.isActive ? "opacity-70" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-lg font-semibold text-[#b86a16]">{metric.num}</p>
                    <p className="text-sm">{metric.label}</p>
                  </div>
                  {rowActions(metric)}
                </div>
                <div className="flex items-center justify-between gap-2">
                  {statusToggle(metric)}
                  <span className="text-xs text-muted-foreground">
                    Order {metric.sortOrder}
                  </span>
                </div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit impact metric" : "Add impact metric"}</DialogTitle>
            <DialogDescription>
              Shown as a stat on the homepage, e.g. &quot;15+&quot; with &quot;Years of experience&quot;.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="metric-num">Figure / value</Label>
              <Input
                id="metric-num"
                value={formData.num}
                onChange={(e) => setFormData({ ...formData, num: e.target.value })}
                placeholder="e.g. 15+, 100%"
                disabled={formLoading}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="metric-label">Label description</Label>
              <Input
                id="metric-label"
                value={formData.label}
                onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                placeholder="e.g. Years of experience"
                disabled={formLoading}
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="metric-order">Order weight</Label>
                <Input
                  id="metric-order"
                  type="text"
                  value={formData.sortOrder}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sortOrder: parseInt(e.target.value) || 0,
                    })
                  }
                  placeholder="Sort order number"
                  className="font-mono"
                  disabled={formLoading}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Display status</Label>
                <Select
                  value={formData.isActive ? "true" : "false"}
                  onValueChange={(val) =>
                    setFormData({ ...formData, isActive: val === "true" })
                  }
                  disabled={formLoading}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Active / showcased</SelectItem>
                    <SelectItem value="false">Inactive / hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={formLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="animate-spin" />}
                Save metric
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        tone="destructive"
        title="Delete this metric?"
        description="This permanently removes the impact metric. This cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />

      {blockedDeleteReason && (
        <AlertDialog
          open={!!blockedDeleteReason}
          onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogMedia tone="warning">
                <AlertTriangle />
              </AlertDialogMedia>
              <AlertDialogTitle>Deletion blocked</AlertDialogTitle>
              <AlertDialogDescription>{blockedDeleteReason}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Close</AlertDialogCancel>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

export default function MetricsCrudPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <MetricsCrudPageContent />
    </Suspense>
  );
}
