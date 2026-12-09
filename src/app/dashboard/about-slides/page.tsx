"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  Images,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  Upload,
  Search,
  AlertTriangle,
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
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";
import Image from "next/image";

type SlideRow = {
  id: string;
  imageUrl: string;
  tag: string;
  alt: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

function AboutSlidesPageContent() {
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

  const [slides, setSlides] = useState<SlideRow[]>([]);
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
    tag: "",
    alt: "",
    sortOrder: 0,
    isActive: true,
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  // Fetch all slides
  const fetchSlides = useCallback(async () => {
    try {
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(
        `/api/about-slides?all=true&page=${page}&limit=${limit}${searchPart}${statusPart}`,
      );
      if (!res.ok) {
        throw new Error("Failed to load slides.");
      }
      const result = await res.json();
      setSlides(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to load slideshow slides.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchSlides();
  }, [fetchSlides]);

  useRealtime(["about_slides"], () => {
    fetchSlides();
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
    setSelectedFile(null);
    // Autofill max display order + 10 logic
    const maxVal = slides.reduce((max, s) => (s.sortOrder > max ? s.sortOrder : max), 0);
    setFormData({
      tag: "",
      alt: "",
      sortOrder: maxVal + 10,
      isActive: true,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (slide: SlideRow) => {
    setEditingId(slide.id);
    setFormError("");
    setSelectedFile(null);
    setFormData({
      tag: slide.tag,
      alt: slide.alt,
      sortOrder: slide.sortOrder,
      isActive: slide.isActive,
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
      const res = await fetch(`/api/about-slides/${deletingId}`, {
        method: "DELETE",
      });
      const data = await getJsonOrError(res, "Failed to delete slide.");
      toast.success("Slide deleted successfully!");
      setDeleteDialogOpen(false);
      fetchSlides();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This slide cannot be deleted because it is still referenced by other active slideshow entries.");
      } else {
        toast.error(err.message || "Failed to delete slide.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (slide: SlideRow) => {
    try {
      const bodyData = new FormData();
      bodyData.append("tag", slide.tag);
      bodyData.append("alt", slide.alt);
      bodyData.append("sortOrder", slide.sortOrder.toString());
      bodyData.append("isActive", (!slide.isActive).toString());

      const res = await fetch(`/api/about-slides/${slide.id}`, {
        method: "PUT",
        body: bodyData,
      });

      const data = await getJsonOrError(res, "Failed to toggle slide status.");

      toast.success(
        slide.isActive
          ? "Slide deactivated successfully!"
          : "Slide activated successfully!",
      );
      fetchSlides();
    } catch (err: any) {
      toast.error(err.message || "Failed to toggle slide status.");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError("");

    if (!formData.tag.trim()) {
      setFormError("Tag is required (e.g. LIFE SKILLS FACILITATOR).");
      setFormLoading(false);
      return;
    }

    if (!editingId && !selectedFile) {
      setFormError("An image file is required to create a slide.");
      setFormLoading(false);
      return;
    }

    try {
      const url = editingId
        ? `/api/about-slides/${editingId}`
        : "/api/about-slides";
      const method = editingId ? "PUT" : "POST";

      const bodyData = new FormData();
      bodyData.append("tag", formData.tag);
      bodyData.append("alt", formData.alt);
      bodyData.append("sortOrder", formData.sortOrder.toString());
      bodyData.append("isActive", formData.isActive.toString());
      if (selectedFile) {
        bodyData.append("file", selectedFile);
      }

      const res = await fetch(url, {
        method,
        body: bodyData,
      });

      const data = await getJsonOrError(res, "Failed to save slide");

      toast.success(
        editingId
          ? "Slide updated successfully!"
          : "Slide created successfully!",
      );
      setModalOpen(false);
      fetchSlides();
    } catch (err: any) {
      setFormError(err.message || "An error occurred.");
      toast.error(err.message || "Failed to save slide.");
    } finally {
      setFormLoading(false);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  const statusToggle = (slide: SlideRow) => (
    <button
      type="button"
      onClick={() => handleToggleActive(slide)}
      title={slide.isActive ? "Click to deactivate" : "Click to activate"}
      className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <StatusBadge tone={slide.isActive ? "success" : "neutral"}>
        {slide.isActive ? "Active" : "Inactive"}
      </StatusBadge>
    </button>
  );

  const rowActions = (slide: SlideRow) => (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEdit(slide)}
        aria-label="Edit slide"
        title="Edit"
      >
        <Pencil />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenDelete(slide.id)}
        aria-label="Delete slide"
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
        title="About Slideshow"
        description="Configure images, tags, and display ordering in the About section slideshow."
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus /> Create slide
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
              aria-label="Search slides"
              placeholder="Search tag or image description…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
              <SelectValue placeholder="All slides" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All slides</SelectItem>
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
      ) : slides.length === 0 ? (
        <Card>
          <EmptyState
            icon={Images}
            title={hasFilters ? "No matching slides" : "No slides yet"}
            description={
              hasFilters
                ? "Try adjusting your search or status filter."
                : "Create a slide to show it in the About section slideshow."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenCreate}>
                  <Plus /> Create slide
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
                  <TableHead className="px-4">Preview</TableHead>
                  <TableHead>Tag</TableHead>
                  <TableHead>Alt text</TableHead>
                  <TableHead>Order</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-24 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {slides.map((slide) => (
                  <TableRow key={slide.id} className={!slide.isActive ? "opacity-70" : ""}>
                    <TableCell className="px-4 py-3">
                      <div className="relative h-10 w-16 overflow-hidden rounded-md border bg-muted">
                        <Image
                          src={slide.imageUrl}
                          alt={slide.alt || "Slide preview"}
                          fill
                          sizes="64px"
                          className="object-cover"
                        />
                      </div>
                    </TableCell>
                    <TableCell className="text-sm font-medium">{slide.tag}</TableCell>
                    <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                      {slide.alt || <span className="italic">No alt text</span>}
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">{slide.sortOrder}</TableCell>
                    <TableCell>{statusToggle(slide)}</TableCell>
                    <TableCell className="pr-4">{rowActions(slide)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {slides.map((slide) => (
              <Card key={slide.id} className={`gap-3 p-4 ${!slide.isActive ? "opacity-70" : ""}`}>
                <div className="flex items-start gap-3">
                  <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md border bg-muted">
                    <Image
                      src={slide.imageUrl}
                      alt={slide.alt || "Slide preview"}
                      fill
                      sizes="96px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-sm font-medium">{slide.tag}</p>
                    <p className="break-words text-xs text-muted-foreground">
                      {slide.alt || "No alt text"}
                    </p>
                    <p className="text-xs text-muted-foreground">Order {slide.sortOrder}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2">
                  {statusToggle(slide)}
                  {rowActions(slide)}
                </div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit slide" : "Add slide"}</DialogTitle>
            <DialogDescription>
              {editingId
                ? "Update the details or replace the image for this slide."
                : "Upload an image and set its tag and position in the slideshow."}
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
              <Label htmlFor="slideTag">Tag (heading)</Label>
              <Input
                id="slideTag"
                value={formData.tag}
                onChange={(e) => setFormData({ ...formData, tag: e.target.value })}
                placeholder="e.g. LIFE SKILLS FACILITATOR"
                disabled={formLoading}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="slideAlt">Image alt text</Label>
              <Input
                id="slideAlt"
                value={formData.alt}
                onChange={(e) => setFormData({ ...formData, alt: e.target.value })}
                placeholder="Description for accessibility"
                disabled={formLoading}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="slideOrder">Order</Label>
                <Input
                  id="slideOrder"
                  type="text"
                  value={formData.sortOrder}
                  onChange={(e) =>
                    setFormData({ ...formData, sortOrder: parseInt(e.target.value) || 0 })
                  }
                  placeholder="Sort order number"
                  disabled={formLoading}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label>Display status</Label>
                <Select
                  value={formData.isActive ? "true" : "false"}
                  onValueChange={(val) => setFormData({ ...formData, isActive: val === "true" })}
                  disabled={formLoading}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Active / Showcased</SelectItem>
                    <SelectItem value="false">Inactive / Hidden</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Slide image</Label>
              <div className="relative rounded-lg border border-dashed bg-muted/30 p-4 text-center transition-colors hover:bg-muted/50">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  aria-label="Choose slide image file"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  disabled={formLoading}
                />
                <Upload className="mx-auto mb-2 size-6 text-muted-foreground" />
                <span className="block break-all text-sm font-medium">
                  {selectedFile ? selectedFile.name : "Click to choose an image"}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  PNG, JPG, or WEBP up to 5MB.
                </span>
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
                Save slide
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        tone="destructive"
        title="Delete this slide?"
        description="This slide will be permanently removed from the About slideshow. This can't be undone."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />

      <AlertDialog
        open={!!blockedDeleteReason}
        onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia tone="warning">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Can&apos;t delete this slide</AlertDialogTitle>
            <AlertDialogDescription>{blockedDeleteReason}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function AboutSlidesPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <AboutSlidesPageContent />
    </Suspense>
  );
}
