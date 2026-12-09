"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  Plus,
  Trash2,
  Edit2,
  FolderOpen,
  BookOpen,
  Search,
  AlertTriangle,
  Loader2,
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
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/page-header";
import { OfferingsConfigTabs } from "@/components/dashboard/offerings-config-tabs";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";

type CategoryRow = {
  id: string;
  name: string;
  description: string | null;
  sanskritText: string | null;
  sanskritMeaning: string | null;
  sortOrder: number;
  isActive: boolean;
};

type SubCategoryRow = {
  id: string;
  name: string;
  description: string | null;
  categoryId: string;
  topTags: string[];
  tags: string[];
  requiresBooking: boolean;
  price: number | null;
  sortOrder: number;
  isActive: boolean;
};

function OfferingsDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination + tab + filter params
  const activeTabName = searchParams.get("tab") || "";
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

  // Data states
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategoryRow[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [loadingSubs, setLoadingSubs] = useState(true);

  const [subPagination, setSubPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Modal control states
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<CategoryRow | null>(null);
  const [catFormData, setCatFormData] = useState({
    name: "",
    description: "",
    sanskritText: "",
    sanskritMeaning: "",
    sortOrder: 10,
    isActive: true,
  });
  const [catFormLoading, setCatFormLoading] = useState(false);

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<SubCategoryRow | null>(null);
  const [subFormData, setSubFormData] = useState({
    name: "",
    description: "",
    topTagsRaw: "",
    tagsRaw: "",
    requiresBooking: true,
    priceRaw: "",
    sortOrder: 10,
    isActive: true,
  });
  const [subFormLoading, setSubFormLoading] = useState(false);

  // Deletion States
  const [deleteCatId, setDeleteCatId] = useState<string | null>(null);
  const [deleteSubId, setDeleteSubId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  // Find active category
  const activeCategory = categories.find((c) => c.name === activeTabName) || categories[0];

  // Fetch Categories
  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/categories?page=1&limit=100");
      if (!res.ok) throw new Error("Failed to load categories");
      const json = await res.json();
      setCategories(json.data);

    } catch (err) {
      console.error(err);
      toast.error("Error loading offering categories");
    } finally {
      setLoadingCats(false);
    }
  }, []);

  // Fetch Sub-Categories belonging to the active Category
  const fetchSubCategories = useCallback(async () => {
    if (!activeCategory) return;
    setLoadingSubs(true);
    try {
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(`/api/sub-categories?categoryId=${activeCategory.id}&page=${page}&limit=${limit}${searchPart}${statusPart}`);
      if (!res.ok) throw new Error("Failed to load sub-categories");
      const json = await res.json();
      setSubCategories(json.data);
      setSubPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading sub-category offerings");
    } finally {
      setLoadingSubs(false);
    }
  }, [activeCategory, page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  useEffect(() => {
    fetchSubCategories();
  }, [fetchSubCategories]);

  // Sync local inputs when URL filter parameters change
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
  }, [searchQuery, statusFilter]);

  // Real-time Sync
  useRealtime(["offering_categories"], fetchCategories);
  useRealtime(["offering_sub_categories"], fetchSubCategories);

  // Tab change handler
  const handleTabChange = (catName: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", catName);
    params.set("page", "1");
    // Preserve filters on tab switch if desired, or reset page
    pushParams(params);
  };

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

  // Category Actions
  const handleOpenAddCat = () => {
    setEditingCat(null);
    // Autofill order logic
    const maxVal = categories.reduce((max, c) => (c.sortOrder > max ? c.sortOrder : max), 0);
    setCatFormData({
      name: "",
      description: "",
      sanskritText: "",
      sanskritMeaning: "",
      sortOrder: maxVal + 10,
      isActive: true,
    });
    setCatModalOpen(true);
  };

  const handleOpenEditCat = (cat: CategoryRow) => {
    setEditingCat(cat);
    setCatFormData({
      name: cat.name,
      description: cat.description || "",
      sanskritText: cat.sanskritText || "",
      sanskritMeaning: cat.sanskritMeaning || "",
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
    });
    setCatModalOpen(true);
  };

  const handleCatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catFormData.name.trim()) {
      toast.error("Category name is required");
      return;
    }
    setCatFormLoading(true);
    const method = editingCat ? "PATCH" : "POST";
    const url = editingCat ? `/api/categories/${editingCat.id}` : "/api/categories";

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(catFormData),
      });
      const data = await getJsonOrError(res, "Failed to save category");

      toast.success(editingCat ? "Category updated successfully" : "Category created successfully");
      setCatModalOpen(false);
      fetchCategories();
    } catch (err: any) {
      toast.error(err.message || "Failed to commit category changes");
    } finally {
      setCatFormLoading(false);
    }
  };

  const handleConfirmDeleteCat = async () => {
    if (!deleteCatId) return;
    try {
      const res = await fetch(`/api/categories/${deleteCatId}`, { method: "DELETE" });
      const data = await getJsonOrError(res, "Failed to delete category");

      toast.success("Category dropped from index");
      fetchCategories();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This category cannot be deleted because it is still referenced by other active offerings. Please remove or reassign those offerings first.");
      } else {
        toast.error(err.message || "Failed to delete category");
      }
    } finally {
      setDeleteCatId(null);
    }
  };

  // Sub-Category Actions
  const handleOpenAddSub = () => {
    if (!activeCategory) {
      toast.error("Create a category folder first!");
      return;
    }
    setEditingSub(null);
    // Autofill subcategory max sort order + 10 logic
    const maxVal = subCategories.reduce((max, s) => (s.sortOrder > max ? s.sortOrder : max), 0);
    setSubFormData({
      name: "",
      description: "",
      topTagsRaw: "",
      tagsRaw: "",
      requiresBooking: true,
      priceRaw: "",
      sortOrder: maxVal + 10,
      isActive: true,
    });
    setSubModalOpen(true);
  };

  const handleOpenEditSub = (sub: SubCategoryRow) => {
    setEditingSub(sub);
    setSubFormData({
      name: sub.name,
      description: sub.description || "",
      topTagsRaw: Array.isArray(sub.topTags) ? sub.topTags.join(", ") : "",
      tagsRaw: Array.isArray(sub.tags) ? sub.tags.join(", ") : "",
      requiresBooking: sub.requiresBooking,
      priceRaw: sub.price ? String(sub.price) : "",
      sortOrder: sub.sortOrder,
      isActive: sub.isActive,
    });
    setSubModalOpen(true);
  };

  const handleSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subFormData.name.trim()) {
      toast.error("Offering name is required");
      return;
    }
    const priceText = subFormData.priceRaw.trim();
    if (priceText && !/^\d+$/.test(priceText)) {
      toast.error("Price must be a whole number of rupees");
      return;
    }
    setSubFormLoading(true);
    const method = editingSub ? "PATCH" : "POST";
    const url = editingSub ? `/api/sub-categories/${editingSub.id}` : "/api/sub-categories";

    const payload = {
      categoryId: activeCategory.id,
      name: subFormData.name,
      description: subFormData.description,
      topTags: subFormData.topTagsRaw.split(",").map((t) => t.trim()).filter(Boolean),
      tags: subFormData.tagsRaw.split(",").map((t) => t.trim()).filter(Boolean),
      requiresBooking: subFormData.requiresBooking,
      price: priceText ? Number(priceText) : null,
      sortOrder: subFormData.sortOrder,
      isActive: subFormData.isActive,
    };

    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await getJsonOrError(res, "Failed to save offering");

      toast.success(editingSub ? "Offering updated successfully" : "Offering created successfully");
      setSubModalOpen(false);
      fetchSubCategories();
    } catch (err: any) {
      toast.error(err.message || "Failed to save offering details");
    } finally {
      setSubFormLoading(false);
    }
  };

  const handleConfirmDeleteSub = async () => {
    if (!deleteSubId) return;
    try {
      const res = await fetch(`/api/sub-categories/${deleteSubId}`, { method: "DELETE" });
      const data = await getJsonOrError(res, "Failed to delete sub-category");
      toast.success("Offering removed successfully");
      fetchSubCategories();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This sub-category offering cannot be deleted because it is still referenced by active booking queues or questionnaires. Please remove or reassign those bookings first.");
      } else {
        toast.error(err.message || "An error occurred");
      }
    } finally {
      setDeleteSubId(null);
    }
  };

  const renderTags = (sub: SubCategoryRow) => {
    const top = Array.isArray(sub.topTags) ? sub.topTags : [];
    const rest = Array.isArray(sub.tags) ? sub.tags : [];
    if (top.length === 0 && rest.length === 0) return <span className="text-xs text-muted-foreground">-</span>;
    return (
      <div className="flex flex-wrap gap-1">
        {top.map((tag) => (
          <StatusBadge key={`t-${tag}`} tone="warning">{tag}</StatusBadge>
        ))}
        {rest.map((tag) => (
          <StatusBadge key={`r-${tag}`}>{tag}</StatusBadge>
        ))}
      </div>
    );
  };

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Manage Offerings"
        description="Configure categories, offerings, slot booking and pricing."
        actions={
          <>
            <Button variant="outline" onClick={handleOpenAddCat}>
              <FolderOpen className="size-4" /> Add category
            </Button>
            <Button onClick={handleOpenAddSub}>
              <Plus className="size-4" /> Add offering
            </Button>
          </>
        }
      />
      <OfferingsConfigTabs />

      {loadingCats && categories.length === 0 ? (
        <PageLoader />
      ) : categories.length === 0 ? (
        <Card>
          <EmptyState
            icon={FolderOpen}
            title="No categories yet"
            description="Create a category first, then add offerings inside it."
            action={
              <Button onClick={handleOpenAddCat}>
                <Plus className="size-4" /> Add category
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="-mx-1 flex gap-1 overflow-x-auto border-b px-1">
            {categories.map((cat) => {
              const isSel = activeCategory?.id === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleTabChange(cat.name)}
                  className={`-mb-px cursor-pointer whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                    isSel
                      ? "border-[#b86a16] text-[#b86a16]"
                      : "border-transparent text-muted-foreground hover:text-[#1c1f4a]"
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>

          {activeCategory && (
            <Card>
              <CardContent className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-display text-lg font-bold text-[#1c1f4a]">{activeCategory.name}</h2>
                    <StatusBadge tone={activeCategory.isActive ? "success" : "neutral"}>
                      {activeCategory.isActive ? "Active on website" : "Hidden"}
                    </StatusBadge>
                  </div>
                  {activeCategory.sanskritText && (
                    <p className="font-serif text-sm italic text-muted-foreground">
                      &ldquo;{activeCategory.sanskritText}&rdquo;
                      {activeCategory.sanskritMeaning ? <> &ndash; {activeCategory.sanskritMeaning}</> : null}
                    </p>
                  )}
                  {activeCategory.description && (
                    <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{activeCategory.description}</p>
                  )}
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button variant="outline" size="sm" onClick={() => handleOpenEditCat(activeCategory)}>
                    <Edit2 className="size-3.5" /> Edit
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDeleteCatId(activeCategory.id)}
                  >
                    <Trash2 className="size-3.5" /> Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleApplyFilters();
                }}
                className="flex flex-col items-end gap-3 sm:flex-row"
              >
                <div className="w-full min-w-[200px] flex-1 space-y-1.5">
                  <Label htmlFor="offSearch">Search offerings</Label>
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="offSearch"
                      placeholder="Search by name or description"
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="w-full space-y-1.5 sm:w-48">
                  <Label>Display status</Label>
                  <Select value={localStatus} onValueChange={setLocalStatus}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All status</SelectItem>
                      <SelectItem value="active">Active only</SelectItem>
                      <SelectItem value="inactive">Hidden only</SelectItem>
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
            </CardContent>
          </Card>

          {loadingSubs && subCategories.length === 0 ? (
            <PageLoader rows={4} />
          ) : subCategories.length === 0 ? (
            <Card>
              <EmptyState
                icon={BookOpen}
                title="No offerings found"
                description="Nothing matches this filter. Add an offering to this category."
              />
            </Card>
          ) : (
            <div className="space-y-4">
              <TablePaginationFooter pagination={subPagination} variant="top" />
              <div className={`transition-opacity duration-200 ${loadingSubs ? "pointer-events-none opacity-50" : ""}`}>
                <Card className="hidden overflow-hidden p-0 md:block">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="px-4">Offering</TableHead>
                        <TableHead>Booking</TableHead>
                        <TableHead>Tags</TableHead>
                        <TableHead>Order</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="px-4 text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {subCategories.map((sub) => (
                        <TableRow key={sub.id}>
                          <TableCell className="px-4">
                            <div className="font-medium text-[#1c1f4a]">{sub.name}</div>
                            {sub.description && (
                              <div className="mt-0.5 max-w-[260px] truncate text-xs text-muted-foreground">{sub.description}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <StatusBadge tone={sub.requiresBooking ? "warning" : "neutral"}>
                              {sub.requiresBooking ? "Slot booking" : "Direct form"}
                            </StatusBadge>
                            <div className="mt-1 text-xs font-medium text-muted-foreground">{sub.price ? `₹${sub.price}` : "Free"}</div>
                          </TableCell>
                          <TableCell>{renderTags(sub)}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">{sub.sortOrder}</TableCell>
                          <TableCell>
                            <StatusBadge tone={sub.isActive ? "success" : "neutral"}>{sub.isActive ? "Active" : "Hidden"}</StatusBadge>
                          </TableCell>
                          <TableCell className="px-4 text-right">
                            <div className="inline-flex gap-1">
                              <Button variant="ghost" size="icon-sm" aria-label="Edit offering" onClick={() => handleOpenEditSub(sub)}>
                                <Edit2 className="size-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label="Delete offering"
                                className="text-destructive hover:text-destructive"
                                onClick={() => setDeleteSubId(sub.id)}
                              >
                                <Trash2 className="size-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Card>

                <div className="space-y-3 md:hidden">
                  {subCategories.map((sub) => (
                    <Card key={sub.id}>
                      <CardContent className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-medium text-[#1c1f4a]">{sub.name}</div>
                            {sub.description && <div className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{sub.description}</div>}
                          </div>
                          <StatusBadge tone={sub.isActive ? "success" : "neutral"}>{sub.isActive ? "Active" : "Hidden"}</StatusBadge>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <StatusBadge tone={sub.requiresBooking ? "warning" : "neutral"}>
                            {sub.requiresBooking ? "Slot booking" : "Direct form"}
                          </StatusBadge>
                          <span className="font-medium">{sub.price ? `₹${sub.price}` : "Free"}</span>
                          <span>Order {sub.sortOrder}</span>
                        </div>
                        {renderTags(sub)}
                        <div className="flex justify-end gap-2 border-t pt-3">
                          <Button variant="outline" size="sm" onClick={() => handleOpenEditSub(sub)}>
                            <Edit2 className="size-3.5" /> Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-destructive hover:text-destructive"
                            onClick={() => setDeleteSubId(sub.id)}
                          >
                            <Trash2 className="size-3.5" /> Delete
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
              <TablePaginationFooter pagination={subPagination} variant="bottom" />
            </div>
          )}
        </div>
      )}

      <Dialog open={catModalOpen} onOpenChange={setCatModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingCat ? "Edit category" : "Add category"}</DialogTitle>
            <DialogDescription>Categories group offerings on the public website.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCatSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="catName">Category name</Label>
              <Input
                id="catName"
                value={catFormData.name}
                onChange={(e) => setCatFormData({ ...catFormData, name: e.target.value })}
                placeholder="e.g. Alternative Therapies"
                required
                disabled={catFormLoading}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="catSanskrit">Sanskrit phrase (optional)</Label>
                <Input
                  id="catSanskrit"
                  value={catFormData.sanskritText}
                  onChange={(e) => setCatFormData({ ...catFormData, sanskritText: e.target.value })}
                  placeholder="e.g. प्राणस्य प्राणः"
                  disabled={catFormLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="catMeaning">Translation</Label>
                <Input
                  id="catMeaning"
                  value={catFormData.sanskritMeaning}
                  onChange={(e) => setCatFormData({ ...catFormData, sanskritMeaning: e.target.value })}
                  placeholder="e.g. Breath of breath"
                  disabled={catFormLoading}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="catDesc">Description</Label>
              <Textarea
                id="catDesc"
                value={catFormData.description}
                onChange={(e) => setCatFormData({ ...catFormData, description: e.target.value })}
                placeholder="Short summary shown on the public listing"
                rows={3}
                disabled={catFormLoading}
              />
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="catOrder">Display order</Label>
                <Input
                  id="catOrder"
                  type="text"
                  inputMode="numeric"
                  value={catFormData.sortOrder === 0 ? "" : catFormData.sortOrder}
                  onChange={(e) => {
                    const val = e.target.value;
                    setCatFormData({ ...catFormData, sortOrder: val === "" ? 0 : parseInt(val) || 0 });
                  }}
                  required
                  disabled={catFormLoading}
                />
              </div>
              <div className="flex h-9 items-center gap-2">
                <Switch
                  id="catActive"
                  checked={catFormData.isActive}
                  onCheckedChange={(v) => setCatFormData({ ...catFormData, isActive: v })}
                  disabled={catFormLoading}
                />
                <Label htmlFor="catActive" className="cursor-pointer">Active on website</Label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCatModalOpen(false)} disabled={catFormLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={catFormLoading}>
                {catFormLoading && <Loader2 className="size-4 animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={subModalOpen} onOpenChange={setSubModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editingSub ? "Edit offering" : "Create offering"}</DialogTitle>
            <DialogDescription>
              {activeCategory ? `In ${activeCategory.name}` : "Offering details"}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="subName">Offering name</Label>
              <Input
                id="subName"
                value={subFormData.name}
                onChange={(e) => setSubFormData({ ...subFormData, name: e.target.value })}
                placeholder="e.g. Breathwork Session (Pranayama)"
                required
                disabled={subFormLoading}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="subDesc">Description</Label>
              <Textarea
                id="subDesc"
                value={subFormData.description}
                onChange={(e) => setSubFormData({ ...subFormData, description: e.target.value })}
                placeholder="Description of the offering"
                rows={3}
                disabled={subFormLoading}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="subTop">Top badges</Label>
                <Input
                  id="subTop"
                  value={subFormData.topTagsRaw}
                  onChange={(e) => setSubFormData({ ...subFormData, topTagsRaw: e.target.value })}
                  placeholder="Popular, New"
                  disabled={subFormLoading}
                />
                <p className="text-xs text-muted-foreground">Comma-separated.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="subTags">Highlight tags</Label>
                <Input
                  id="subTags"
                  value={subFormData.tagsRaw}
                  onChange={(e) => setSubFormData({ ...subFormData, tagsRaw: e.target.value })}
                  placeholder="60 Mins, Holistic"
                  disabled={subFormLoading}
                />
                <p className="text-xs text-muted-foreground">Comma-separated.</p>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="subPrice">Price (₹)</Label>
                <Input
                  id="subPrice"
                  type="text"
                  inputMode="numeric"
                  value={subFormData.priceRaw}
                  onChange={(e) => setSubFormData({ ...subFormData, priceRaw: e.target.value.replace(/\D/g, "") })}
                  placeholder="Leave empty for free"
                  disabled={subFormLoading}
                />
                <p className="text-xs text-muted-foreground">Paid offerings show a UPI QR / Pay button and need a receipt.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="subOrder">Display order</Label>
                <Input
                  id="subOrder"
                  type="text"
                  inputMode="numeric"
                  value={subFormData.sortOrder === 0 ? "" : subFormData.sortOrder}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSubFormData({ ...subFormData, sortOrder: val === "" ? 0 : parseInt(val) || 0 });
                  }}
                  required
                  disabled={subFormLoading}
                />
              </div>
            </div>
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="requiresBooking" className="cursor-pointer">Requires timing slot selection</Label>
                <Switch
                  id="requiresBooking"
                  checked={subFormData.requiresBooking}
                  onCheckedChange={(v) => setSubFormData({ ...subFormData, requiresBooking: v })}
                  disabled={subFormLoading}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="subActive" className="cursor-pointer">Show on website</Label>
                <Switch
                  id="subActive"
                  checked={subFormData.isActive}
                  onCheckedChange={(v) => setSubFormData({ ...subFormData, isActive: v })}
                  disabled={subFormLoading}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setSubModalOpen(false)} disabled={subFormLoading}>
                Cancel
              </Button>
              <Button type="submit" disabled={subFormLoading}>
                {subFormLoading && <Loader2 className="size-4 animate-spin" />} Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteCatId}
        onOpenChange={(open) => !open && setDeleteCatId(null)}
        tone="destructive"
        title="Delete this category?"
        description="Offerings and bookings under this category will no longer match it. This cannot be undone."
        confirmLabel="Delete category"
        onConfirm={handleConfirmDeleteCat}
      />

      <ConfirmDialog
        open={!!deleteSubId}
        onOpenChange={(open) => !open && setDeleteSubId(null)}
        tone="destructive"
        title="Delete this offering?"
        description="This cannot be undone and will affect live booking options."
        confirmLabel="Delete offering"
        onConfirm={handleConfirmDeleteSub}
      />

      <AlertDialog open={!!blockedDeleteReason} onOpenChange={(open) => !open && setBlockedDeleteReason(null)}>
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
    </div>
  );
}

export default function OfferingsDashboard() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-8 h-8 text-[#b86a16] animate-spin" />
      </div>
    }>
      <OfferingsDashboardContent />
    </Suspense>
  );
}
