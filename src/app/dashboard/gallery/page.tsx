"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  Camera,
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
import { Checkbox } from "@/components/ui/checkbox";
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

type GalleryItemRow = {
  id: string;
  imageUrl: string;
  caption: string;
  showInScroll: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

function GalleryCrudPageContent() {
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

  const [items, setItems] = useState<GalleryItemRow[]>([]);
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
    caption: "",
    showInScroll: true,
    sortOrder: 0,
    isActive: true,
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  // Fetch all gallery items
  const fetchItems = useCallback(async () => {
    try {
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(
        `/api/gallery?all=true&page=${page}&limit=${limit}${searchPart}${statusPart}`,
      );
      if (!res.ok) {
        throw new Error("Failed to load gallery items.");
      }
      const result = await res.json();
      setItems(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to load gallery items.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useRealtime(["gallery"], () => {
    fetchItems();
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
    const maxVal = items.reduce((max, i) => (i.sortOrder > max ? i.sortOrder : max), 0);
    setFormData({
      caption: "",
      showInScroll: true,
      sortOrder: maxVal + 10,
      isActive: true,
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (item: GalleryItemRow) => {
    setEditingId(item.id);
    setFormError("");
    setSelectedFile(null);
    setFormData({
      caption: item.caption,
      showInScroll: item.showInScroll,
      sortOrder: item.sortOrder,
      isActive: item.isActive,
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
      const res = await fetch(`/api/gallery/${deletingId}`, {
        method: "DELETE",
      });
      const data = await getJsonOrError(res, "Failed to delete item.");
      toast.success("Gallery item deleted successfully!");
      setDeleteDialogOpen(false);
      fetchItems();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This gallery item cannot be deleted because it is still referenced by other active records.");
      } else {
        toast.error(err.message || "Failed to delete item.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (item: GalleryItemRow) => {
    try {
      const bodyData = new FormData();
      bodyData.append("caption", item.caption);
      bodyData.append("showInScroll", item.showInScroll.toString());
      bodyData.append("sortOrder", item.sortOrder.toString());
      bodyData.append("isActive", (!item.isActive).toString());

      const res = await fetch(`/api/gallery/${item.id}`, {
        method: "PUT",
        body: bodyData,
      });

      const data = await getJsonOrError(res, "Failed to update item display settings.");

      toast.success(
        item.isActive
          ? "Gallery item hidden successfully!"
          : "Gallery item showcased successfully!",
      );
      fetchItems();
    } catch (err: any) {
      toast.error(err.message || "Failed to update display settings.");
    }
  };

  const handleToggleScroll = async (item: GalleryItemRow) => {
    try {
      const bodyData = new FormData();
      bodyData.append("caption", item.caption);
      bodyData.append("showInScroll", (!item.showInScroll).toString());
      bodyData.append("sortOrder", item.sortOrder.toString());
      bodyData.append("isActive", item.isActive.toString());

      const res = await fetch(`/api/gallery/${item.id}`, {
        method: "PUT",
        body: bodyData,
      });

      const data = await getJsonOrError(res, "Failed to update marquee track settings.");

      toast.success(
        item.showInScroll
          ? "Item removed from marquee track."
          : "Item streaming in marquee track!",
      );
      fetchItems();
    } catch (err: any) {
      toast.error(err.message || "Failed to update display settings.");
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

    if (!editingId && !selectedFile) {
      setFormError("An image file is required to create a gallery item.");
      setFormLoading(false);
      return;
    }

    try {
      const url = editingId ? `/api/gallery/${editingId}` : "/api/gallery";
      const method = editingId ? "PUT" : "POST";

      const bodyData = new FormData();
      bodyData.append("caption", formData.caption);
      bodyData.append("showInScroll", formData.showInScroll.toString());
      bodyData.append("sortOrder", formData.sortOrder.toString());
      bodyData.append("isActive", formData.isActive.toString());
      if (selectedFile) {
        bodyData.append("file", selectedFile);
      }

      const res = await fetch(url, {
        method,
        body: bodyData,
      });

      const data = await getJsonOrError(res, "Failed to save item");

      toast.success(
        editingId
          ? "Gallery item updated successfully!"
          : "Gallery item created successfully!",
      );
      setModalOpen(false);
      fetchItems();
    } catch (err: any) {
      setFormError(err.message || "An error occurred.");
      toast.error(err.message || "Failed to save item.");
    } finally {
      setFormLoading(false);
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  return (
    <div className="w-full">
      <PageHeader
        title="Gallery"
        description="Publish pictures to the gallery page, or select specific highlights to stream in the marquee track."
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus /> Create gallery item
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
              aria-label="Search gallery"
              placeholder="Search by caption…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-48" aria-label="Filter by status">
              <SelectValue placeholder="All items" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All items</SelectItem>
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
      ) : items.length === 0 ? (
        <Card>
          <EmptyState
            icon={Camera}
            title={hasFilters ? "No matching gallery items" : "No gallery items yet"}
            description={
              hasFilters
                ? "Try adjusting your search or status filter."
                : "Create a gallery item to publish a picture on the gallery page."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenCreate}>
                  <Plus /> Create gallery item
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={pagination} variant="top" />

          <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {items.map((item) => (
              <Card key={item.id} className="gap-0 overflow-hidden py-0">
                <div className="relative aspect-[4/3] w-full bg-muted">
                  <Image
                    src={item.imageUrl}
                    alt={item.caption || "Gallery item"}
                    fill
                    sizes="(min-width: 1536px) 20vw, (min-width: 1280px) 25vw, (min-width: 1024px) 33vw, (min-width: 480px) 50vw, 100vw"
                    className={`object-cover ${!item.isActive ? "opacity-60" : ""}`}
                  />
                </div>
                <div className="flex flex-1 flex-col gap-3 p-4">
                  <div className="min-w-0 space-y-1">
                    <p className="line-clamp-2 text-sm font-medium">
                      {item.caption || (
                        <span className="italic text-muted-foreground">No caption</span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">Order {item.sortOrder}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(item)}
                      title={item.isActive ? "Click to hide" : "Click to activate"}
                      className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <StatusBadge tone={item.isActive ? "success" : "neutral"}>
                        {item.isActive ? "Active" : "Inactive"}
                      </StatusBadge>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleScroll(item)}
                      title={
                        item.showInScroll
                          ? "Click to remove from marquee track"
                          : "Click to stream in marquee track"
                      }
                      className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <StatusBadge tone={item.showInScroll ? "warning" : "neutral"}>
                        {item.showInScroll ? "In marquee" : "Not in marquee"}
                      </StatusBadge>
                    </button>
                  </div>
                  <div className="mt-auto flex items-center justify-end gap-1 border-t pt-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEdit(item)}
                    >
                      <Pencil /> Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenDelete(item.id)}
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 /> Delete
                    </Button>
                  </div>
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
            <DialogTitle>{editingId ? "Edit gallery item" : "Add gallery item"}</DialogTitle>
            <DialogDescription>
              {editingId
                ? "Update the details or replace the image."
                : "Upload an image and choose where it appears."}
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
              <Label htmlFor="galleryCaption">Caption</Label>
              <Input
                id="galleryCaption"
                value={formData.caption}
                onChange={(e) => setFormData({ ...formData, caption: e.target.value })}
                placeholder="Brief caption"
                disabled={formLoading}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="galleryOrder">Order</Label>
                <Input
                  id="galleryOrder"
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

            <div className="flex items-center gap-2">
              <Checkbox
                id="showInScroll"
                checked={formData.showInScroll}
                onCheckedChange={(checked) =>
                  setFormData({ ...formData, showInScroll: checked === true })
                }
                disabled={formLoading}
              />
              <Label htmlFor="showInScroll" className="cursor-pointer font-normal">
                Show this image in the marquee track
              </Label>
            </div>

            <div className="space-y-1.5">
              <Label>Gallery image</Label>
              <div className="relative rounded-lg border border-dashed bg-muted/30 p-4 text-center transition-colors hover:bg-muted/50">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  aria-label="Choose gallery image file"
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
                Save item
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        tone="destructive"
        title="Delete this gallery item?"
        description="This image will be permanently removed from the gallery. This can't be undone."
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
            <AlertDialogTitle>Can&apos;t delete this item</AlertDialogTitle>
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

export default function GalleryCrudPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <GalleryCrudPageContent />
    </Suspense>
  );
}
