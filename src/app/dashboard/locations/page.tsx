"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import { MapPin, Plus, Trash2, Pencil, Loader2, Search } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { OfferingsConfigTabs } from "@/components/dashboard/offerings-config-tabs";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

type LocationRow = {
  id: string;
  name: string;
  type: "online" | "offline";
  url: string;
  createdAt: string | null;
};

function LocationsDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // main pagination & filter params
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const typeFilter = searchParams.get("type") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localType, setLocalType] = useState(typeFilter);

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

  // Sync local states with URL parameters
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalType(typeFilter);
  }, [searchQuery, typeFilter]);

  // Core Data states
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [loadingLoc, setLoadingLoc] = useState(true);

  const [locPagination, setLocPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Modal Dialogs Control
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<LocationRow | null>(null);
  const [locFormData, setLocFormData] = useState({
    name: "",
    type: "online",
    url: "",
  });
  const [locFormLoading, setLocFormLoading] = useState(false);

  // Deletion States
  const [deleteLocId, setDeleteLocId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  // Fetch functions
  const fetchLocations = useCallback(async () => {
    try {
      const searchPart = searchQuery
        ? `&search=${encodeURIComponent(searchQuery)}`
        : "";
      const typePart = typeFilter !== "all" ? `&type=${typeFilter}` : "";

      const res = await fetch(
        `/api/locations?page=${page}&limit=${limit}${searchPart}${typePart}`,
      );
      if (!res.ok) throw new Error("Failed to load locations");
      const result = await res.json();
      setLocations(result.data);
      setLocPagination(result.pagination);
    } catch (err: any) {
      console.error(err);
      toast.error("Error loading locations/virtual locations");
    } finally {
      setLoadingLoc(false);
    }
  }, [page, limit, searchQuery, typeFilter]);

  useEffect(() => {
    fetchLocations();
  }, [fetchLocations]);

  // Real-time listener
  useRealtime(["session_locations"], fetchLocations);

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", localSearch.trim());
    params.set("type", localType);
    params.set("page", "1");
    pushParams(params);
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalType("all");

    const params = new URLSearchParams(searchParams.toString());
    params.set("search", "");
    params.set("type", "all");
    params.set("page", "1");
    pushParams(params);
  };

  // Loc actions
  const handleOpenAddLoc = () => {
    setEditingLoc(null);
    setLocFormData({ name: "", type: "online", url: "" });
    setLocModalOpen(true);
  };

  const handleOpenEditLoc = (loc: LocationRow) => {
    setEditingLoc(loc);
    setLocFormData({ name: loc.name, type: loc.type, url: loc.url });
    setLocModalOpen(true);
  };

  const handleLocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locFormData.name.trim() || !locFormData.url.trim()) {
      toast.error("All details must be filled");
      return;
    }

    setLocFormLoading(true);
    const method = editingLoc ? "PATCH" : "POST";
    const path = editingLoc
      ? `/api/locations/${editingLoc.id}`
      : "/api/locations";

    try {
      const res = await fetch(path, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(locFormData),
      });

      const result = await getJsonOrError(res, "Failed to commit location update.");

      toast.success(
        editingLoc
          ? "Location updated successfully"
          : "Location created successfully",
      );
      setLocModalOpen(false);
      fetchLocations();
    } catch (err: any) {
      toast.error(err.message || "Failed to save details");
    } finally {
      setLocFormLoading(false);
    }
  };

  const handleConfirmDeleteLoc = async () => {
    if (!deleteLocId) return;
    try {
      const res = await fetch(`/api/locations/${deleteLocId}`, {
        method: "DELETE",
      });
      const result = await getJsonOrError(res, "Failed to delete location.");

      toast.success("Location dropped from directory");
      fetchLocations();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This location cannot be deleted because it is still referenced by other active bookings or slots. Please remove or reassign those bookings first.");
      } else {
        toast.error(err.message || "Could not delete location");
      }
    } finally {
      setDeleteLocId(null);
    }
  };

  const hasFilters = !!searchQuery || typeFilter !== "all";

  const typeBadge = (loc: LocationRow) => (
    <StatusBadge
      tone={loc.type === "online" ? "info" : "success"}
      className="capitalize"
    >
      {loc.type}
    </StatusBadge>
  );

  const urlLink = (loc: LocationRow) => (
    <a
      href={loc.url}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all text-sm text-[#b86a16] underline-offset-2 hover:underline"
    >
      {loc.url}
    </a>
  );

  const rowActions = (loc: LocationRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => handleOpenEditLoc(loc)}
        aria-label="Edit location"
        title="Edit location"
      >
        <Pencil />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={() => setDeleteLocId(loc.id)}
        aria-label="Delete location"
        title="Delete location"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Trash2 />
      </Button>
    </div>
  );

  return (
    <div className="w-full">
      <PageHeader
        title="Session Locations"
        description="Configure physical locations, online Zoom meeting integrations, and custom slots formats."
        actions={
          <Button onClick={handleOpenAddLoc}>
            <Plus /> Add location
          </Button>
        }
      />
      <OfferingsConfigTabs />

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
              aria-label="Search locations"
              placeholder="Search by name..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localType} onValueChange={setLocalType}>
            <SelectTrigger className="w-full md:w-48" aria-label="Filter by format type">
              <SelectValue placeholder="All format types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All format types</SelectItem>
              <SelectItem value="offline">Offline</SelectItem>
              <SelectItem value="online">Online</SelectItem>
            </SelectContent>
          </Select>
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

      {loadingLoc ? (
        <PageLoader rows={5} />
      ) : locations.length === 0 ? (
        <Card>
          <EmptyState
            icon={MapPin}
            title="No locations found"
            description="Try adjusting your search query or format type filters to find locations."
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={locPagination} variant="top" />

          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>URL / Map pin</TableHead>
                  <TableHead className="pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {locations.map((loc) => (
                  <TableRow key={loc.id}>
                    <TableCell className="px-4 py-3 text-sm font-medium">
                      {loc.name}
                    </TableCell>
                    <TableCell>{typeBadge(loc)}</TableCell>
                    <TableCell className="max-w-[300px] truncate">
                      {urlLink(loc)}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {rowActions(loc)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {locations.map((loc) => (
              <Card key={loc.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-medium">{loc.name}</p>
                    {typeBadge(loc)}
                  </div>
                  {rowActions(loc)}
                </div>
                <div className="min-w-0">{urlLink(loc)}</div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={locPagination} variant="bottom" />
        </div>
      )}

      <Dialog open={locModalOpen} onOpenChange={setLocModalOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>
              {editingLoc ? "Edit session location" : "Add session location"}
            </DialogTitle>
            <DialogDescription>
              Physical venue or online meeting link used for session slots.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleLocSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="loc-name">Location name</Label>
              <Input
                id="loc-name"
                value={locFormData.name}
                onChange={(e) =>
                  setLocFormData({ ...locFormData, name: e.target.value })
                }
                placeholder="e.g. Hyderabad Hitech City / Skype Virtual Room"
                disabled={locFormLoading}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-type">Format type</Label>
              <Select
                value={locFormData.type}
                onValueChange={(val) =>
                  setLocFormData({
                    ...locFormData,
                    type: val as "online" | "offline",
                  })
                }
                disabled={locFormLoading}
              >
                <SelectTrigger id="loc-type" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="offline">Offline</SelectItem>
                  <SelectItem value="online">Online</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="loc-url">URL / Maps location link</Label>
              <Input
                id="loc-url"
                value={locFormData.url}
                onChange={(e) =>
                  setLocFormData({ ...locFormData, url: e.target.value })
                }
                placeholder="e.g. Google Maps Pin Link or Zoom/Google Meet Link"
                disabled={locFormLoading}
                required
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLocModalOpen(false)}
                disabled={locFormLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={locFormLoading}>
                {locFormLoading && <Loader2 className="animate-spin" />}
                {locFormLoading ? "Saving…" : "Save location"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteLocId}
        onOpenChange={(open) => !open && setDeleteLocId(null)}
        tone="destructive"
        title="Delete this location?"
        description="This location will be permanently deleted. Existing session slots bound to it may fail to render location URLs properly."
        confirmLabel="Delete"
        onConfirm={handleConfirmDeleteLoc}
      />

      {blockedDeleteReason && (
        <AlertDialog
          open={!!blockedDeleteReason}
          onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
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

export default function LocationsDashboard() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <LocationsDashboardContent />
    </Suspense>
  );
}
