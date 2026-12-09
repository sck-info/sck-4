"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import {
  MessageSquare,
  Edit2,
  Trash2,
  CheckCircle,
  Loader2,
  Heart,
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
import { Textarea } from "@/components/ui/textarea";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/dashboard/page-header";
import { OfferingsConfigTabs } from "@/components/dashboard/offerings-config-tabs";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

type FeedbackRow = {
  id: string;
  userName: string;
  subCategoryName: string;
  rating: number;
  comments: string | null;
  enhancedFeedback: string | null;
  isActive: boolean;
  createdAt: string;
};

function FeedbacksPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination & filter params
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const ratingFilter = searchParams.get("rating") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [localRating, setLocalRating] = useState(ratingFilter);

  const pushParams = useCallback(
    (newParams: Record<string, string>, replace = false) => {
      const params = new URLSearchParams(searchParams.toString());
      Object.entries(newParams).forEach(([k, v]) => {
        if (v) params.set(k, v);
        else params.delete(k);
      });
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router, searchParams]
  );

  useEffect(() => {
    const params: Record<string, string> = {};
    let changed = false;
    if (!searchParams.get("page")) {
      params.page = "1";
      changed = true;
    }
    if (!searchParams.get("limit")) {
      params.limit = String(DEFAULT_PAGE_LIMIT);
      changed = true;
    }
    if (changed) {
      pushParams(params, true);
    }
  }, [searchParams, pushParams]);

  // Sync local states with URL parameters
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
    setLocalRating(ratingFilter);
  }, [searchQuery, statusFilter, ratingFilter]);

  // Data states
  const [feedbacks, setFeedbacks] = useState<FeedbackRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Action states
  const [editingFeedback, setEditingFeedback] = useState<FeedbackRow | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formData, setFormData] = useState({ enhancedFeedback: "" });
  const [deleteFeedbackId, setDeleteFeedbackId] = useState<string | null>(null);

  // Fetch Feedbacks
  const fetchFeedbacks = useCallback(async () => {
    try {
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const ratingPart = ratingFilter !== "all" ? `&rating=${ratingFilter}` : "";

      const res = await fetch(`/api/feedbacks?page=${page}&limit=${limit}${searchPart}${statusPart}${ratingPart}`);
      if (!res.ok) throw new Error("Failed to load feedbacks");
      const json = await res.json();
      setFeedbacks(json.data);
      setPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading feedbacks catalog");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter, ratingFilter]);

  useEffect(() => {
    fetchFeedbacks();
  }, [fetchFeedbacks]);

  // Real-time synchronization
  useRealtime(["feedbacks"], fetchFeedbacks);

  // Apply & Clear triggers
  const handleApplyFilters = () => {
    pushParams({
      search: localSearch.trim(),
      status: localStatus,
      rating: localRating,
      page: "1",
    });
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");
    setLocalRating("all");
    pushParams({
      search: "",
      status: "all",
      rating: "all",
      page: "1",
    });
  };

  // Toggle Showcase status (isActive)
  const handleToggleShowcase = async (item: FeedbackRow) => {
    try {
      const res = await fetch(`/api/feedbacks/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !item.isActive }),
      });

      if (!res.ok) throw new Error("Failed to toggle testimonial status");
      toast.success(item.isActive ? "Removed testimonial from landing page" : "Showcased testimonial on landing page!");
      fetchFeedbacks();
    } catch (err: any) {
      toast.error(err.message || "Action failed.");
    }
  };

  // Submit edit (enhanced feedback details)
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFeedback) return;
    setFormLoading(true);

    try {
      const res = await fetch(`/api/feedbacks/${editingFeedback.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enhancedFeedback: formData.enhancedFeedback }),
      });

      if (!res.ok) throw new Error("Failed to save testimonials changes");
      toast.success("Testimonials content compiled successfully!");
      setEditingFeedback(null);
      fetchFeedbacks();
    } catch (err: any) {
      toast.error(err.message || "Compile failed.");
    } finally {
      setFormLoading(false);
    }
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deleteFeedbackId) return;
    try {
      const res = await fetch(`/api/feedbacks/${deleteFeedbackId}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to remove feedback");
      toast.success("Feedback removed successfully");
      fetchFeedbacks();
    } catch (err: any) {
      toast.error(err.message || "Failed to remove feedback.");
    } finally {
      setDeleteFeedbackId(null);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all" || ratingFilter !== "all";

  const openEdit = (item: FeedbackRow) => {
    setEditingFeedback(item);
    setFormData({ enhancedFeedback: item.enhancedFeedback || item.comments || "" });
  };

  const stars = (rating: number) => (
    <span className="whitespace-nowrap font-semibold text-[#b86a16]" title={`${rating} stars`}>
      {"★".repeat(rating)}
      {"☆".repeat(5 - rating)}
    </span>
  );

  const rowActions = (item: FeedbackRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => openEdit(item)}
        aria-label="Compile / edit testimonial"
        title="Compile / Edit Testimonial"
      >
        <Edit2 />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleToggleShowcase(item)}
        aria-label={item.isActive ? "Hide testimonial" : "Showcase testimonial"}
        aria-pressed={item.isActive}
        title={item.isActive ? "Hide Testimonial" : "Showcase Testimonial"}
        className={
          item.isActive
            ? "bg-[#eaf2eb] text-[#2f6a3d] hover:bg-[#eaf2eb] hover:text-[#2f6a3d]"
            : "text-muted-foreground"
        }
      >
        <CheckCircle />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDeleteFeedbackId(item.id)}
        aria-label="Delete feedback"
        title="Delete Feedback"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Feedbacks & Testimonials Compiler"
        description="Review ratings, rewrite submissions into polished testimonials, and toggle landing page visibility."
      />
      <OfferingsConfigTabs />

      <Card className="p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
          className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <div className="w-full space-y-1.5 sm:min-w-[220px] sm:flex-1">
            <Label htmlFor="feedback-search">Search feedback</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="feedback-search"
                type="text"
                placeholder="Search seeker, offering, comments..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="w-full space-y-1.5 sm:w-40">
            <Label>Rating</Label>
            <Select value={localRating} onValueChange={setLocalRating}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Ratings" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Ratings</SelectItem>
                <SelectItem value="5">5 Stars</SelectItem>
                <SelectItem value="4">4 Stars</SelectItem>
                <SelectItem value="3">3 Stars</SelectItem>
                <SelectItem value="2">2 Stars</SelectItem>
                <SelectItem value="1">1 Star</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="w-full space-y-1.5 sm:w-44">
            <Label>Visibility status</Label>
            <Select value={localStatus} onValueChange={setLocalStatus}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Showcased</SelectItem>
                <SelectItem value="inactive">Hidden</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex w-full gap-2 sm:w-auto">
            <Button type="button" variant="outline" onClick={handleClearFilters} className="flex-1 sm:flex-none">
              Clear
            </Button>
            <Button type="submit" className="flex-1 sm:flex-none">
              Apply
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={6} />
      ) : feedbacks.length === 0 ? (
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No feedbacks found"
            description={
              hasFilters
                ? "Try adjusting your search query, status, or rating filter to locate records."
                : "Seeker feedback will appear here once it is submitted."
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={pagination} variant="top" />

          {/* Mobile cards */}
          <div className="space-y-3 md:hidden">
            {feedbacks.map((item) => (
              <Card key={item.id} className={`gap-3 p-4 ${!item.isActive ? "opacity-75" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1c1f4a]">{item.userName}</p>
                    <p className="truncate text-xs text-muted-foreground">{item.subCategoryName}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1 text-sm">
                    {stars(item.rating)}
                    <StatusBadge tone={item.isActive ? "success" : "neutral"}>
                      {item.isActive ? "Showcased" : "Hidden"}
                    </StatusBadge>
                  </div>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Raw comments</p>
                  <p className="text-muted-foreground">
                    {item.comments || <span className="italic">No comments</span>}
                  </p>
                </div>
                <div className="space-y-1 text-sm">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Testimonial (compiled)</p>
                  {item.enhancedFeedback ? (
                    <p className="flex items-start gap-1.5 text-[#1c1f4a]">
                      <Heart className="mt-0.5 size-3.5 shrink-0 fill-[#b86a16]/20 text-[#b86a16]" />
                      <span>{item.enhancedFeedback}</span>
                    </p>
                  ) : (
                    <p className="italic text-muted-foreground">Not compiled yet</p>
                  )}
                </div>
                <div className="flex justify-end border-t pt-3">{rowActions(item)}</div>
              </Card>
            ))}
          </div>

          {/* Desktop table */}
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer Name</TableHead>
                  <TableHead>Session Offering</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Raw Comments</TableHead>
                  <TableHead>Testimonial (Compiled)</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {feedbacks.map((item) => (
                  <TableRow key={item.id} className={!item.isActive ? "opacity-75" : ""}>
                    <TableCell className="font-medium text-[#1c1f4a]">{item.userName}</TableCell>
                    <TableCell>{item.subCategoryName}</TableCell>
                    <TableCell>{stars(item.rating)}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-muted-foreground" title={item.comments || ""}>
                      {item.comments || <span className="italic">No comments</span>}
                    </TableCell>
                    <TableCell className="max-w-[250px] truncate" title={item.enhancedFeedback || ""}>
                      {item.enhancedFeedback ? (
                        <span className="flex items-center gap-1.5">
                          <Heart className="size-3.5 shrink-0 fill-[#b86a16]/20 text-[#b86a16]" />
                          <span className="truncate">{item.enhancedFeedback}</span>
                        </span>
                      ) : (
                        <span className="italic text-muted-foreground">Not compiled yet</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{rowActions(item)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={!!editingFeedback} onOpenChange={(open) => !open && setEditingFeedback(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Compile seeker review testimonial</DialogTitle>
            <DialogDescription>
              Rewrite the seeker&apos;s comment into a polished testimonial for the website.
            </DialogDescription>
          </DialogHeader>

          {editingFeedback && (
            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="space-y-0.5">
                  <span className="block text-xs font-medium uppercase text-muted-foreground">Customer</span>
                  <span className="font-medium text-[#1c1f4a]">{editingFeedback.userName}</span>
                </div>
                <div className="space-y-0.5">
                  <span className="block text-xs font-medium uppercase text-muted-foreground">Session offering</span>
                  <span className="font-medium text-[#1c1f4a]">{editingFeedback.subCategoryName}</span>
                </div>
              </div>

              <div className="space-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm">
                <span className="block text-xs font-medium uppercase text-muted-foreground">
                  Seeker&apos;s raw feedback
                </span>
                <p className="italic leading-relaxed text-foreground">
                  &quot;{editingFeedback.comments || "No comments written."}&quot;
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="enhancedFeedback">Polished testimonial (website view)</Label>
                <Textarea
                  id="enhancedFeedback"
                  rows={4}
                  value={formData.enhancedFeedback}
                  onChange={(e) => setFormData({ enhancedFeedback: e.target.value })}
                  disabled={formLoading}
                  placeholder="Rewrite seeker comment into a polished testimonial..."
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingFeedback(null)}
                  disabled={formLoading}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={formLoading}>
                  {formLoading ? <Loader2 className="animate-spin" /> : "Save Testimonial"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteFeedbackId}
        onOpenChange={(open) => !open && setDeleteFeedbackId(null)}
        title="Confirm feedback removal"
        description="Are you sure you want to permanently delete this seeker review? This action cannot be undone."
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function FeedbacksPage() {
  return (
    <Suspense fallback={<PageLoader rows={6} />}>
      <FeedbacksPageContent />
    </Suspense>
  );
}
