"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import {
  Plus,
  Search,
  Copy,
  CopyPlus,
  Check,
  Megaphone,
  Users,
  MoreHorizontal,
  Pencil,
  Trash2,
  ExternalLink,
  X,
  Play,
  Lock,
  RotateCcw,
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
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FilterBar, FilterField } from "@/components/dashboard/filter-bar";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge, type StatusTone } from "@/components/dashboard/status-badge";
import type { Campaign } from "@/types/campaign";

const STATUS_TONE: Record<string, StatusTone> = {
  PUBLISHED: "success",
  CLOSED: "danger",
  DRAFT: "neutral",
};

const STATUS_LABEL: Record<string, string> = {
  PUBLISHED: "Published",
  CLOSED: "Closed",
  DRAFT: "Draft",
};

function CampaignsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const search = searchParams.get("search") || "";
  const statusFilter = searchParams.get("status") || "all";

  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => {
    setLocalSearch(search);
  }, [search]);

  const [campaignsList, setCampaignsList] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [deleteCampaign, setDeleteCampaign] = useState<Campaign | null>(null);
  const [copiedCode, setCopiedCode] = useState("");
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);

  const fetchCampaigns = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const searchPart = search ? `&search=${encodeURIComponent(search)}` : "";
        const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

        const res = await fetch(`/api/campaigns?page=${page}&limit=${limit}${searchPart}${statusPart}`);
        if (!res.ok) throw new Error("Failed to load campaigns list.");
        const json = await res.json();
        if (json.success) {
          setCampaignsList(json.data || []);
          if (json.pagination) setPagination(json.pagination);
        }
      } catch {
        toast.error("Error loading campaigns dashboard.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [page, limit, search, statusFilter],
  );

  useEffect(() => {
    fetchCampaigns();
  }, [fetchCampaigns]);

  useRealtime(["campaigns", "campaign_responses"], () => fetchCampaigns(true));

  /* ---- filters (URL driven, as before) ---- */
  const applyFilters = (next: { search?: string; status?: string }) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", "1");
    const nextSearch = next.search ?? localSearch;
    const nextStatus = next.status ?? statusFilter;
    if (nextSearch.trim()) params.set("search", nextSearch.trim());
    else params.delete("search");
    if (nextStatus !== "all") params.set("status", nextStatus);
    else params.delete("status");
    router.push(`${pathname}?${params.toString()}`);
  };

  const clearFilters = () => {
    setLocalSearch("");
    const params = new URLSearchParams();
    params.set("page", "1");
    params.set("limit", limit);
    router.push(`${pathname}?${params.toString()}`);
  };

  const hasFilters = Boolean(search) || statusFilter !== "all";

  /* ---- actions (unchanged behaviour) ---- */
  const handleToggleStatus = async (camp: Campaign, newStatus: string) => {
    try {
      const patchRes = await fetch(`/api/campaigns/${camp.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (patchRes.ok) {
        toast.success(`Campaign marked as ${newStatus}`);
        fetchCampaigns(true);
      }
    } catch {
      toast.error("Failed to update status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteCampaign) return;
    try {
      const res = await fetch(`/api/campaigns/${deleteCampaign.id}`, { method: "DELETE" });
      const json = await getJsonOrError(res, "Failed to delete campaign.");
      if (json.success) {
        toast.success("Campaign deleted successfully.");
        fetchCampaigns();
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to delete campaign.");
    } finally {
      setDeleteCampaign(null);
    }
  };

  const handleCopyLink = (code: string) => {
    if (typeof window === "undefined") return;
    navigator.clipboard.writeText(`${window.location.origin}/campaigns/${code}`);
    setCopiedCode(code);
    toast.success("Campaign link copied to clipboard!");
    setTimeout(() => setCopiedCode(""), 2000);
  };

  const handleDuplicate = async (camp: Campaign) => {
    if (duplicatingId) return;
    setDuplicatingId(camp.id);
    toast.loading(`Duplicating "${camp.title}"...`, { id: "duplicate-campaign" });
    try {
      const res = await fetch(`/api/campaigns/${camp.id}/duplicate`, {
        method: "POST",
      });
      const json = await getJsonOrError(res, "Failed to duplicate campaign.");
      if (json.success && json.id) {
        toast.success("Campaign duplicated! Opening editor...", {
          id: "duplicate-campaign",
        });
        router.push(`/dashboard/campaigns/${json.id}/edit`);
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to duplicate campaign.";
      toast.error(message, { id: "duplicate-campaign" });
    } finally {
      setDuplicatingId(null);
    }
  };

  const plainDescription = (html?: string | null) =>
    html ? html.replace(/<[^>]*>/g, "") : "";

  /* ---- small pieces ---- */
  const renderStatusAction = (camp: Campaign) => {
    if (camp.status === "DRAFT")
      return (
        <Button size="sm" onClick={() => handleToggleStatus(camp, "PUBLISHED")} className="bg-[#3f7a4d] text-white hover:bg-[#3f7a4d]/90">
          <Play /> Publish
        </Button>
      );
    if (camp.status === "PUBLISHED")
      return (
        <Button size="sm" variant="outline" onClick={() => handleToggleStatus(camp, "CLOSED")}>
          <Lock /> Close
        </Button>
      );
    return (
      <Button size="sm" variant="outline" onClick={() => handleToggleStatus(camp, "PUBLISHED")}>
        <RotateCcw /> Reopen
      </Button>
    );
  };

  const renderRowMenu = (camp: Campaign) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${camp.title}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/campaigns/${camp.id}/edit`}>
            <Pencil /> Edit form
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => void handleDuplicate(camp)}
          disabled={duplicatingId === camp.id}
        >
          <CopyPlus /> {duplicatingId === camp.id ? "Duplicating..." : "Duplicate"}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/campaigns/${camp.id}/responses`}>
            <Users /> View responses
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => handleCopyLink(camp.code)}>
          <Copy /> Copy public link
        </DropdownMenuItem>
        {camp.status === "PUBLISHED" && (
          <DropdownMenuItem asChild>
            <a href={`/campaigns/${camp.code}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> Open public form
            </a>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-destructive focus:bg-destructive/10 focus:text-destructive"
          onSelect={() => setDeleteCampaign(camp)}
        >
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        icon={Megaphone}
        title="Campaign forms"
        description="Build public forms, share the link and review the responses."
        actions={
          <Button asChild>
            <Link href="/dashboard/campaigns/new">
              <Plus /> Create campaign form
            </Link>
          </Button>
        }
      />

      {/* Filters */}
      <FilterBar onApply={() => applyFilters({})} onClear={clearFilters} >
        <FilterField kind="search" label="Search" htmlFor="filter-search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="filter-search"
              aria-label="Search campaigns"
              placeholder="Search campaigns by title…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </FilterField>
        <FilterField kind="select" label="Status">
          <Select value={statusFilter} onValueChange={(v) => applyFilters({ status: v })}>
            <SelectTrigger className="w-full" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="DRAFT">Draft</SelectItem>
              <SelectItem value="PUBLISHED">Published</SelectItem>
              <SelectItem value="CLOSED">Closed</SelectItem>
            </SelectContent>
          </Select>
        </FilterField>
      </FilterBar>

      <TablePaginationFooter pagination={pagination} variant="top" />

      {/* Content */}
      {loading ? (
        <Card className="gap-3 p-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </Card>
      ) : campaignsList.length === 0 ? (
        <Card>
          <EmptyState
            icon={Megaphone}
            title={hasFilters ? "No campaigns match your filters" : "No campaigns yet"}
            description={
              hasFilters
                ? "Try a different search or clear the filters."
                : "Create your first campaign form to start collecting responses."
            }
            action={
              hasFilters ? (
                <Button variant="outline" onClick={clearFilters}>
                  <X /> Clear filters
                </Button>
              ) : (
                <Button asChild>
                  <Link href="/dashboard/campaigns/new">
                    <Plus /> Create campaign form
                  </Link>
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Table: md and up */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-[38%] pl-4">Campaign</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Responses</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {campaignsList.map((camp) => (
                  <TableRow key={camp.id}>
                    <TableCell className="pl-4">
                      <Link
                        href={`/dashboard/campaigns/${camp.id}/edit`}
                        className="font-medium text-foreground hover:text-[#b86a16] hover:underline"
                      >
                        {camp.title}
                      </Link>
                      <p className="max-w-sm truncate text-xs text-muted-foreground">
                        {plainDescription(camp.description) || "No description"}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-[#b86a16]">
                          {camp.code}
                        </code>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => handleCopyLink(camp.code)}
                          aria-label="Copy public link"
                          title="Copy public link"
                        >
                          {copiedCode === camp.code ? <Check className="text-[#3f7a4d]" /> : <Copy />}
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Link
                        href={`/dashboard/campaigns/${camp.id}/responses`}
                        className="inline-flex items-center gap-1.5 text-sm hover:text-[#b86a16] hover:underline"
                        title="View responses"
                      >
                        <Users className="size-4 text-muted-foreground" />
                        {camp.responseCount || 0}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={STATUS_TONE[camp.status]}>
                        {STATUS_LABEL[camp.status] ?? camp.status}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="pr-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {renderStatusAction(camp)}
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/dashboard/campaigns/${camp.id}/edit`}>
                            <Pencil /> Edit
                          </Link>
                        </Button>
                        {renderRowMenu(camp)}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Cards: below md */}
          <div className="grid gap-3 md:hidden">
            {campaignsList.map((camp) => (
              <Card key={camp.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/dashboard/campaigns/${camp.id}/edit`}
                      className="block truncate font-medium hover:text-[#b86a16]"
                    >
                      {camp.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      {plainDescription(camp.description) || "No description"}
                    </p>
                  </div>
                  {renderRowMenu(camp)}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone={STATUS_TONE[camp.status]}>
                    {STATUS_LABEL[camp.status] ?? camp.status}
                  </StatusBadge>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-[#b86a16]">
                    {camp.code}
                  </code>
                  <Link
                    href={`/dashboard/campaigns/${camp.id}/responses`}
                    className="ml-auto inline-flex items-center gap-1.5 text-sm hover:text-[#b86a16]"
                  >
                    <Users className="size-4 text-muted-foreground" />
                    {camp.responseCount || 0} responses
                  </Link>
                </div>
                <div className="flex gap-2">
                  {renderStatusAction(camp)}
                  <Button asChild variant="outline" size="sm" className="flex-1">
                    <Link href={`/dashboard/campaigns/${camp.id}/edit`}>
                      <Pencil /> Edit
                    </Link>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      <TablePaginationFooter pagination={pagination} variant="bottom" />

      <AlertDialog
        open={!!deleteCampaign}
        onOpenChange={(open) => !open && setDeleteCampaign(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteCampaign?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              All sections, questions and submitted responses for this campaign will be permanently
              deleted. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Delete campaign
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-64 w-full" />
        </div>
      }
    >
      <CampaignsContent />
    </Suspense>
  );
}
