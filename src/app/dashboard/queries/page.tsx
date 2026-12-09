"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import {
  MessageSquare,
  Reply as ReplyIcon,
  Trash2,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Mail,
  Phone,
  Search,
  MoreHorizontal,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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

interface QueryRow {
  id: string;
  name: string;
  email: string;
  phoneCode: string;
  phone: string;
  message: string;
  status: "pending" | "replied";
  replyMessage: string | null;
  repliedAt: string | null;
  createdAt: string;
}

function QueriesPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination & filter params
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || DEFAULT_PAGE_LIMIT.toString());
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);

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
      params.limit = DEFAULT_PAGE_LIMIT.toString();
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
  }, [searchQuery, statusFilter]);

  const [queries, setQueries] = useState<QueryRow[]>([]);
  const isInitialLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [error, setError] = useState("");

  // Reply state
  const [replyDialogOpen, setReplyDialogOpen] = useState(false);
  const [activeQuery, setActiveQuery] = useState<QueryRow | null>(null);
  const [activeQueryReplies, setActiveQueryReplies] = useState<any[]>([]);
  const [loadingReplies, setLoadingReplies] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyLoading, setReplyLoading] = useState(false);

  // Delete state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteQueryId, setDeleteQueryId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  const fetchQueries = useCallback(async () => {
    try {
      setError("");
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(`/api/queries?page=${page}&limit=${limit}${searchPart}${statusPart}`);
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to load queries.");
      }
      const result = await res.json();
      setQueries(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      setError(err.message || "An error occurred while loading queries.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchQueries();
  }, [fetchQueries]);

  useRealtime(["user_queries"], () => {
    fetchQueries();
  });

  const handleApplyFilters = () => {
    pushParams({
      search: localSearch.trim(),
      status: localStatus,
      page: "1",
    });
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");
    pushParams({
      search: "",
      status: "all",
      page: "1",
    });
  };

  const handleOpenReply = async (query: QueryRow) => {
    setActiveQuery(query);
    setReplyText("");
    setActiveQueryReplies([]);
    setReplyDialogOpen(true);
    setLoadingReplies(true);
    try {
      const res = await fetch(`/api/queries/${query.id}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setActiveQueryReplies(json.data.replies || []);
        }
      }
    } catch (err) {
      console.error("Failed to load conversation history:", err);
    } finally {
      setLoadingReplies(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeQuery || !replyText.trim()) return;
    setReplyLoading(true);

    try {
      const res = await fetch(`/api/queries/${activeQuery.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyMessage: replyText.trim() }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Failed to dispatch reply message.");

      toast.success("Reply successfully sent via WhatsApp!");
      setReplyText("");
      
      // Refresh replies list
      const freshRes = await fetch(`/api/queries/${activeQuery.id}`);
      if (freshRes.ok) {
        const freshJson = await freshRes.json();
        if (freshJson.success && freshJson.data) {
          setActiveQueryReplies(freshJson.data.replies || []);
        }
      }
      fetchQueries();
    } catch (err: any) {
      toast.error(err.message || "Could not send reply.");
    } finally {
      setReplyLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteQueryId) return;
    try {
      const res = await fetch(`/api/queries/${deleteQueryId}`, { method: "DELETE" });
      const result = await res.json();
      if (!res.ok) {
        if (res.status === 409 || result.error === "dependency_conflict") {
          setBlockedDeleteReason(result.message || "This query cannot be deleted due to existing dependencies.");
          return;
        }
        throw new Error(result.error || "Failed to delete query.");
      }

      toast.success("Contact query deleted successfully.");
      fetchQueries();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete query.");
    } finally {
      setDeleteQueryId(null);
      setDeleteDialogOpen(false);
    }
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };


  const hasFilters = !!searchQuery || statusFilter !== "all";

  const statusBadge = (query: QueryRow) => (
    <StatusBadge tone={query.status === "replied" ? "success" : "warning"}>
      {query.status === "replied" ? "Replied" : "Pending"}
    </StatusBadge>
  );

  const rowActions = (query: QueryRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${query.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onSelect={() => handleOpenReply(query)}>
          <ReplyIcon />
          {query.status === "replied" ? "View conversation" : "Send WhatsApp reply"}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            setDeleteQueryId(query.id);
            setDeleteDialogOpen(true);
          }}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 /> Delete query
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const replyPreview = (query: QueryRow) =>
    query.replyMessage ? (
      <div className="mt-2 rounded-md border bg-muted/40 p-2">
        <p className="text-xs font-medium text-muted-foreground">Reply sent</p>
        <p className="text-sm italic">&ldquo;{query.replyMessage}&rdquo;</p>
      </div>
    ) : null;

  return (
    <div className="w-full">
      <PageHeader
        title="Contact queries"
        description="Review inquiries submitted by users and reply directly through your WhatsApp gateway."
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
              aria-label="Search queries"
              placeholder="Search by name, email, phone or message…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Filter by status">
              <SelectValue placeholder="All queries" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All queries</SelectItem>
              <SelectItem value="pending">Pending only</SelectItem>
              <SelectItem value="replied">Replied only</SelectItem>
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
        <PageLoader rows={6} />
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : queries.length === 0 ? (
        <Card>
          <EmptyState
            icon={MessageSquare}
            title="No queries found"
            description="Try adjusting your search or status filter to find inquiries."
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
          <TablePaginationFooter pagination={pagination} variant="top" />

          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Customer</TableHead>
                  <TableHead>Contact details</TableHead>
                  <TableHead>Message</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {queries.map((query) => (
                  <TableRow key={query.id}>
                    <TableCell className="px-4 py-3 text-sm font-medium">{query.name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      <div className="flex flex-col gap-1">
                        <span className="flex items-center gap-1.5">
                          <Mail className="size-3.5 shrink-0" /> {query.email}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Phone className="size-3.5 shrink-0" /> {query.phoneCode} {query.phone}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[280px] whitespace-normal text-sm text-muted-foreground">
                      <p className="line-clamp-2" title={query.message}>{query.message}</p>
                      {replyPreview(query)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(query.createdAt)}
                    </TableCell>
                    <TableCell>{statusBadge(query)}</TableCell>
                    <TableCell className="pr-4 text-right">{rowActions(query)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {queries.map((query) => (
              <Card key={query.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{query.name}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(query.createdAt)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {statusBadge(query)}
                    {rowActions(query)}
                  </div>
                </div>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p className="flex items-center gap-1.5 break-all">
                    <Mail className="size-3.5 shrink-0" /> {query.email}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="size-3.5 shrink-0" /> {query.phoneCode} {query.phone}
                  </p>
                </div>
                <div className="text-sm">
                  <p className="line-clamp-3 break-words">{query.message}</p>
                  {replyPreview(query)}
                </div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={replyDialogOpen} onOpenChange={(open) => { if (!open) setReplyDialogOpen(false); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Reply via WhatsApp</DialogTitle>
            <DialogDescription>
              Your reply is sent to the customer&apos;s phone through the WhatsApp gateway.
            </DialogDescription>
          </DialogHeader>

          {activeQuery && (
            <form onSubmit={handleSendReply} className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Customer</p>
                  <p className="font-medium">{activeQuery.name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Phone number</p>
                  <p className="font-medium">{activeQuery.phoneCode} {activeQuery.phone}</p>
                </div>
              </div>

              <div className="space-y-1.5 rounded-md border bg-muted/40 p-3 text-sm">
                <p className="text-xs font-medium text-muted-foreground">Original message</p>
                <p className="whitespace-pre-wrap break-words">{activeQuery.message}</p>
              </div>

              {activeQueryReplies.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium">
                    Previous replies ({activeQueryReplies.length})
                  </p>
                  <div className="max-h-40 divide-y overflow-y-auto rounded-md border px-3">
                    {activeQueryReplies.map((reply, index) => (
                      <div key={reply.id} className="space-y-1 py-2 text-sm">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>Reply #{index + 1}</span>
                          <span>{formatDate(reply.createdAt)}</span>
                        </div>
                        <p className="whitespace-pre-wrap break-words">{reply.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {loadingReplies && (
                <div className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  <span>Loading previous replies…</span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="replyText">Reply message</Label>
                <Textarea
                  id="replyText"
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  disabled={replyLoading}
                  placeholder="Type the message to send to the customer's phone..."
                  required
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReplyDialogOpen(false)}
                  disabled={replyLoading}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={replyLoading}>
                  {replyLoading && <Loader2 className="animate-spin" />}
                  Send WhatsApp message
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        tone="destructive"
        title="Delete this query?"
        description="This contact query will be permanently deleted. This action cannot be undone."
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

export default function QueriesPage() {
  return (
    <Suspense fallback={<PageLoader rows={6} />}>
      <QueriesPageContent />
    </Suspense>
  );
}
