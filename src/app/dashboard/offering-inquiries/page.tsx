"use client";

import React, { useState, useEffect, useCallback, useRef, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import { HelpCircle, Search, Download, Trash2, Edit2, Loader2, Mail, MoreHorizontal, ExternalLink } from "lucide-react";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { formatDate } from "@/lib/format";

type InquiryRow = {
  id: string;
  name: string;
  phoneCode: string;
  phone: string;
  email: string | null;
  status: "pending" | "completed" | "cancelled";
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

const formatLocalDateYMD = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function OfferingInquiriesContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL pagination & filter params
  const page = parseInt(searchParams.get("page") || "1");
  const limit = parseInt(searchParams.get("limit") || DEFAULT_PAGE_LIMIT.toString());
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";
  const startDateParam = searchParams.get("startDate") || "";
  const endDateParam = searchParams.get("endDate") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [dateRange, setDateRange] = useState<DateRange | undefined>(() => {
    if (startDateParam && endDateParam) {
      return {
        from: new Date(startDateParam),
        to: new Date(endDateParam),
      };
    }
    return undefined;
  });

  // Table state
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: DEFAULT_PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });

  // Edit modal state
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingInquiry, setEditingInquiry] = useState<InquiryRow | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhoneCode, setEditPhoneCode] = useState("+91");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editStatus, setEditStatus] = useState<"pending" | "completed" | "cancelled">("pending");
  const [editNotes, setEditNotes] = useState("");
  const [editLoading, setEditLoading] = useState(false);

  // Delete modal state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteInquiryId, setDeleteInquiryId] = useState<string | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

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

  // Sync filter inputs when URL changes
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
    if (startDateParam && endDateParam) {
      setDateRange({
        from: new Date(startDateParam),
        to: new Date(endDateParam),
      });
    } else {
      setDateRange(undefined);
    }
  }, [searchQuery, statusFilter, startDateParam, endDateParam]);

  const fetchInquiries = useCallback(async () => {
    try {
      setLoading(true);
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const datePart =
        startDateParam && endDateParam
          ? `&startDate=${startDateParam}&endDate=${endDateParam}`
          : "";

      const res = await fetch(
        `/api/offering-inquiries?page=${page}&limit=${limit}${searchPart}${statusPart}${datePart}`
      );
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to load offering inquiries.");
      }
      const result = await res.json();
      setInquiries(result.data || []);
      setPagination(result.pagination);
    } catch (err: any) {
      toast.error(err.message || "Failed to fetch offering inquiries.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter, startDateParam, endDateParam]);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  useRealtime(["offering_inquiries"], () => {
    fetchInquiries();
  });

  const handleApplyFilters = () => {
    const params: Record<string, string> = {
      search: localSearch.trim(),
      status: localStatus,
      page: "1",
    };

    if (dateRange?.from) {
      params.startDate = formatLocalDateYMD(dateRange.from);
    } else {
      params.startDate = "";
    }

    if (dateRange?.to) {
      params.endDate = formatLocalDateYMD(dateRange.to);
    } else {
      params.endDate = "";
    }

    pushParams(params);
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");
    setDateRange(undefined);
    pushParams({
      search: "",
      status: "all",
      startDate: "",
      endDate: "",
      page: "1",
    });
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const statusPart = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const datePart =
        startDateParam && endDateParam
          ? `&startDate=${startDateParam}&endDate=${endDateParam}`
          : "";

      const res = await fetch(
        `/api/offering-inquiries?export=true${searchPart}${statusPart}${datePart}`
      );
      if (!res.ok) throw new Error("Failed to export inquiries");
      const json = await res.json();
      const rows: InquiryRow[] = json.data || [];

      const headers = [
        "Inquiry ID",
        "Seeker Name",
        "Phone Code",
        "Phone Number",
        "Email Address",
        "Status",
        "Admin Notes",
        "Created At",
      ];

      const csvRows = [headers.join(",")];

      for (const r of rows) {
        const values = [
          r.id,
          r.name || "",
          r.phoneCode || "",
          r.phone || "",
          r.email || "",
          r.status || "",
          r.notes || "",
          formatDate(r.createdAt),
        ];

        const escaped = values.map((val) => {
          const stringified = String(val);
          if (
            stringified.includes(",") ||
            stringified.includes('"') ||
            stringified.includes("\n")
          ) {
            return `"${stringified.replace(/"/g, '""')}"`;
          }
          return stringified;
        });

        csvRows.push(escaped.join(","));
      }

      const csvContent =
        "data:text/csv;charset=utf-8,\uFEFF" + encodeURIComponent(csvRows.join("\n"));
      const link = document.createElement("a");
      link.setAttribute("href", csvContent);
      link.setAttribute(
        "download",
        `offering_inquiries_export_${new Date().toISOString().split("T")[0]}.csv`
      );
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      toast.success("Inquiries CSV exported successfully!");
    } catch (err: any) {
      toast.error(err.message || "Failed to export inquiries.");
    } finally {
      setExporting(false);
    }
  };

  const handleOpenEdit = (inquiry: InquiryRow) => {
    setEditingInquiry(inquiry);
    setEditName(inquiry.name);
    setEditPhoneCode(inquiry.phoneCode || "+91");
    setEditPhone(inquiry.phone || "");
    setEditEmail(inquiry.email || "");
    setEditStatus(inquiry.status);
    setEditNotes(inquiry.notes || "");
    setEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInquiry) return;
    setEditLoading(true);

    try {
      const res = await fetch(`/api/offering-inquiries/${editingInquiry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          phoneCode: editPhoneCode.trim(),
          phone: editPhone.replace(/\D/g, ""),
          email: editEmail.trim() || null,
          status: editStatus,
          notes: editNotes.trim() || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update inquiry.");

      toast.success("Inquiry updated successfully.");
      setEditModalOpen(false);
      fetchInquiries();
    } catch (err: any) {
      toast.error(err.message || "Failed to update inquiry.");
    } finally {
      setEditLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteInquiryId) return;
    setDeleteLoading(true);

    try {
      const res = await fetch(`/api/offering-inquiries/${deleteInquiryId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete inquiry.");

      toast.success("Offering inquiry record deleted.");
      setDeleteDialogOpen(false);
      setDeleteInquiryId(null);
      fetchInquiries();
    } catch (err: any) {
      toast.error(err.message || "Failed to delete inquiry.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const statusTone = (s: InquiryRow["status"]) =>
    s === "completed" ? "success" : s === "cancelled" ? "danger" : "warning";

  const requestDelete = (id: string) => {
    setDeleteInquiryId(id);
    setDeleteDialogOpen(true);
  };

  const rowActions = (inquiry: InquiryRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Row actions">
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => handleOpenEdit(inquiry)}>
          <Edit2 className="size-4" /> Edit inquiry &amp; notes
        </DropdownMenuItem>
        <DropdownMenuItem
          className="text-destructive focus:text-destructive"
          onClick={() => requestDelete(inquiry.id)}
        >
          <Trash2 className="size-4" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const waLink = (inquiry: InquiryRow) => {
    const cleanPhone = inquiry.phone.replace(/\D/g, "");
    const cleanCode = inquiry.phoneCode.replace(/\+/g, "");
    return `https://wa.me/${cleanCode}${cleanPhone}`;
  };

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Offering Inquiries Queue"
        description="Review and manage requests from seekers seeking direct guidance on choosing the right offering."
        actions={
          <Button
            variant="outline"
            onClick={handleExportCSV}
            disabled={exporting || inquiries.length === 0}
          >
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Export inquiries (CSV)
          </Button>
        }
      />

      <Card>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleApplyFilters();
            }}
            className="flex flex-col items-end gap-3 md:flex-row"
          >
            <div className="w-full min-w-[200px] flex-1 space-y-1.5">
              <Label htmlFor="inqSearch">Search seeker</Label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="inqSearch"
                  placeholder="Search seeker name, phone, email..."
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>
            <div className="w-full space-y-1.5 md:w-48">
              <Label>Inquiry status</Label>
              <Select value={localStatus} onValueChange={setLocalStatus}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="pending">Pending only</SelectItem>
                  <SelectItem value="completed">Completed only</SelectItem>
                  <SelectItem value="cancelled">Cancelled only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="w-full space-y-1.5 md:w-56">
              <Label>Date range</Label>
              <DateRangePicker value={dateRange} onChange={setDateRange} />
            </div>
            <div className="flex w-full gap-2 md:w-auto">
              <Button type="button" variant="outline" onClick={handleClearFilters} className="flex-1 md:flex-none">
                Clear
              </Button>
              <Button type="submit" className="flex-1 md:flex-none">
                Apply
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : inquiries.length === 0 ? (
        <Card>
          <EmptyState
            icon={HelpCircle}
            title="No offering inquiries found"
            description={
              searchQuery || statusFilter !== "all" || startDateParam
                ? "No records matched your search or status criteria. Try clearing filters."
                : "When seekers ask for guidance on the offerings page, their requests will appear here in real-time."
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="hidden overflow-hidden p-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Seeker details</TableHead>
                  <TableHead>WhatsApp phone</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Admin notes</TableHead>
                  <TableHead>Requested date</TableHead>
                  <TableHead className="px-4 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {inquiries.map((inquiry) => (
                  <TableRow key={inquiry.id}>
                    <TableCell className="px-4">
                      <div className="font-medium text-[#1c1f4a]">{inquiry.name}</div>
                      {inquiry.email ? (
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                          <Mail className="size-3" />
                          {inquiry.email}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-xs italic text-muted-foreground">No email provided</div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-xs font-medium">
                          {inquiry.phoneCode} {inquiry.phone}
                        </span>
                        <Button variant="ghost" size="icon-sm" asChild>
                          <a href={waLink(inquiry)} target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp" title="Chat on WhatsApp">
                            <ExternalLink className="size-3.5" />
                          </a>
                        </Button>
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge tone={statusTone(inquiry.status)} className="capitalize">
                        {inquiry.status}
                      </StatusBadge>
                    </TableCell>
                    <TableCell className="max-w-xs">
                      {inquiry.notes ? (
                        <p className="line-clamp-2 text-sm">{inquiry.notes}</p>
                      ) : (
                        <span className="text-xs italic text-muted-foreground">No notes added</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(inquiry.createdAt)}
                    </TableCell>
                    <TableCell className="px-4 text-right">{rowActions(inquiry)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          <div className="space-y-3 md:hidden">
            {inquiries.map((inquiry) => (
              <Card key={inquiry.id}>
                <CardContent className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1c1f4a]">{inquiry.name}</div>
                      {inquiry.email ? (
                        <div className="mt-0.5 flex items-center gap-1 break-all text-xs text-muted-foreground">
                          <Mail className="size-3 shrink-0" />
                          {inquiry.email}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-xs italic text-muted-foreground">No email provided</div>
                      )}
                    </div>
                    <StatusBadge tone={statusTone(inquiry.status)} className="capitalize">
                      {inquiry.status}
                    </StatusBadge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-mono font-medium text-foreground">
                      {inquiry.phoneCode} {inquiry.phone}
                    </span>
                    <span>{formatDate(inquiry.createdAt)}</span>
                  </div>
                  {inquiry.notes ? (
                    <p className="line-clamp-3 text-sm">{inquiry.notes}</p>
                  ) : (
                    <p className="text-xs italic text-muted-foreground">No notes added</p>
                  )}
                  <div className="flex justify-end gap-2 border-t pt-3">
                    <Button variant="outline" size="sm" asChild>
                      <a href={waLink(inquiry)} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5" /> WhatsApp
                      </a>
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => handleOpenEdit(inquiry)}>
                      <Edit2 className="size-3.5" /> Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => requestDelete(inquiry.id)}
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit offering inquiry</DialogTitle>
            <DialogDescription>
              Update seeker contact details, consultation status, and internal notes.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="editName">Seeker name</Label>
              <Input
                id="editName"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="editCode">Code</Label>
                <Input
                  id="editCode"
                  required
                  value={editPhoneCode}
                  onChange={(e) => setEditPhoneCode(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="col-span-2 space-y-1.5">
                <Label htmlFor="editPhone">WhatsApp phone</Label>
                <Input
                  id="editPhone"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="editEmail">Email address</Label>
              <Input
                id="editEmail"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="seeker@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <Label>Inquiry status</Label>
              <Select value={editStatus} onValueChange={(val: any) => setEditStatus(val)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending (Awaiting call)</SelectItem>
                  <SelectItem value="completed">Completed (Spoke with user)</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="editNotes">Admin notes &amp; remarks</Label>
              <Textarea
                id="editNotes"
                rows={3}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Log discussion details, seeker questions, or recommendations..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={editLoading}
                onClick={() => setEditModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={editLoading}>
                {editLoading ? <Loader2 className="size-4 animate-spin" /> : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete offering inquiry"
        description="Are you sure you want to delete this guidance inquiry record? This action cannot be undone."
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default function OfferingInquiriesPage() {
  return (
    <Suspense
      fallback={<PageLoader rows={5} />}
    >
      <OfferingInquiriesContent />
    </Suspense>
  );
}
