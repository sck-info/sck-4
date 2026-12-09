"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { useSession } from "next-auth/react";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import {
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  Eye,
  Phone,
  Mail,
  User,
  Download,
  Search,
  CalendarPlus,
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
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { formatDate, formatTimeRange } from "@/lib/format";
import { getGoogleCalendarUrl } from "@/lib/calendar";

type BookingRow = {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  userPhone: string | null;
  subCategoryName: string;
  slotDate: string | null;
  startTime: string | null;
  endTime: string | null;
  selectedFormat: string | null;
  locationName: string | null;
  locationUrl: string | null;
  formResponses: Record<string, any>;
  status: "pending" | "confirmed" | "cancellation_pending" | "cancelled" | "completed";
  paymentStatus: "pending" | "completed" | "refunded";
  cancellationReason?: string | null;
  createdAt: string;
};

function BookingsDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
 
  const formatLocalDateYMD = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // URL query params
  const statusFilter = searchParams.get("status") || "all";
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const categoryFilter = searchParams.get("category") || "all";
  const subCategoryFilter = searchParams.get("subCategory") || "all";
  const searchQuery = searchParams.get("search") || "";

  const defaultFrom = new Date();
  defaultFrom.setMonth(defaultFrom.getMonth() - 1);
  const defaultFromStr = defaultFrom.toISOString().split("T")[0];
  const defaultToStr = new Date().toISOString().split("T")[0];

  const startDateParam = searchParams.get("startDate") || defaultFromStr;
  const endDateParam = searchParams.get("endDate") || defaultToStr;

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [localCategory, setLocalCategory] = useState(categoryFilter);
  const [localSubCategory, setLocalSubCategory] = useState(subCategoryFilter);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(startDateParam),
    to: new Date(endDateParam),
  });

  const pushParams = useCallback((params: URLSearchParams, replace = false) => {
    const url = `${pathname}?${params.toString()}`;
    if (replace) router.replace(url);
    else router.push(url);
  }, [pathname, router]);

  // Sync local states with URL params
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
    setLocalCategory(categoryFilter);
    setLocalSubCategory(subCategoryFilter);
    setDateRange({
      from: new Date(startDateParam),
      to: new Date(endDateParam),
    });
  }, [searchQuery, statusFilter, categoryFilter, subCategoryFilter, startDateParam, endDateParam]);

  // Data states
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [subCategories, setSubCategories] = useState<{ id: string; name: string; categoryId: string }[]>([]);
  const [allQuestions, setAllQuestions] = useState<Record<string, string>>({});
  const [sortedQuestions, setSortedQuestions] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Action states
  const [viewResponsesBooking, setViewResponsesBooking] = useState<BookingRow | null>(null);

  useEffect(() => {
    if (!viewResponsesBooking) {
      setSortedQuestions([]);
      return;
    }
    const fetchSortedQuestions = async () => {
      try {
        const subObj = subCategories.find((s) => s.name === viewResponsesBooking.subCategoryName);
        const subId = subObj?.id;
        if (!subId) return;
        const res = await fetch(`/api/sub-categories/${subId}/questions`);
        if (res.ok) {
          const json = await res.json();
          setSortedQuestions(json.data || []);
        }
      } catch (err) {
        console.error("Failed to load sorted questions:", err);
      }
    };
    fetchSortedQuestions();
  }, [viewResponsesBooking, subCategories]);

  const [cancelBooking, setCancelBooking] = useState<BookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  // Transition dialog confirm states
  const [confirmStatusUpdate, setConfirmStatusUpdate] = useState<{
    booking: BookingRow;
    nextStatus: BookingRow["status"];
  } | null>(null);

  // Load Categories & Sub-Categories Config
  useEffect(() => {
    const fetchConfig = async () => {
      try {
        const catRes = await fetch("/api/categories");
        if (catRes.ok) {
          const json = await catRes.json();
          setCategories(json.data || []);
        }
        const subRes = await fetch("/api/sub-categories");
        if (subRes.ok) {
          const json = await subRes.json();
          setSubCategories(json.data || []);
        }
        const qRes = await fetch("/api/questions?limit=500");
        if (qRes.ok) {
          const json = await qRes.json();
          const qMap: Record<string, string> = {};
          (json.data || []).forEach((q: any) => {
            qMap[q.id] = q.fieldLabel;
          });
          setAllQuestions(qMap);
        }
      } catch (err) {
        console.error("Failed to load category filters or questions:", err);
      }
    };
    fetchConfig();
  }, []);

  // Fetch Bookings Queue
  const fetchBookings = useCallback(async (isSilent = false) => {
    if (!isSilent) {
      setLoading(true);
    }
    try {
      const statusQuery = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const catQuery = categoryFilter !== "all" ? `&category=${encodeURIComponent(categoryFilter)}` : "";
      const subCatQuery = subCategoryFilter !== "all" ? `&subCategory=${encodeURIComponent(subCategoryFilter)}` : "";
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const datePart = `&startDate=${startDateParam}&endDate=${endDateParam}`;
 
      const res = await fetch(`/api/bookings?page=${page}&limit=${limit}${statusQuery}${catQuery}${subCatQuery}${searchPart}${datePart}`);
      if (!res.ok) throw new Error("Failed to load bookings");
      const json = await res.json();
      const mapped = (json.data || []).map((b: any) => ({
        id: b.id,
        status: b.status,
        selectedFormat: b.selectedFormat,
        formResponses: b.formResponses,
        userCancellationReason: b.userCancellationReason,
        adminCancellationReason: b.adminCancellationReason,
        paymentReceiptUrl: b.paymentReceiptUrl,
        createdAt: b.createdAt,
        userId: b.user?.id || "",
        userName: b.user?.name || "Guest",
        userEmail: b.user?.email || "",
        userPhone: b.user?.phone || null,
        subCategoryName: b.subCategory?.name || "",
        slotDate: b.slot?.slotDate || null,
        startTime: b.slot?.startTime || null,
        endTime: b.slot?.endTime || null,
      }));
      setBookings(mapped);
      setPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading bookings queue");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, subCategoryFilter, searchQuery, page, limit, startDateParam, endDateParam]);

  useEffect(() => {
    fetchBookings(true);
  }, [fetchBookings]);

  // Real-time updates
  useRealtime(["bookings", "feedbacks"], () => fetchBookings(true));

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", localSearch.trim());
    params.set("status", localStatus);
    params.set("category", localCategory);
    params.set("subCategory", localSubCategory);
    if (dateRange?.from) {
      params.set("startDate", formatLocalDateYMD(dateRange.from));
    } else {
      params.delete("startDate");
    }
    if (dateRange?.to) {
      params.set("endDate", formatLocalDateYMD(dateRange.to));
    } else {
      params.delete("endDate");
    }
    params.set("page", "1");
    pushParams(params);
  };

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");
    setLocalCategory("all");
    setLocalSubCategory("all");
    const dFrom = new Date();
    dFrom.setMonth(dFrom.getMonth() - 1);
    setDateRange({
      from: dFrom,
      to: new Date(),
    });
 
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", "");
    params.set("status", "all");
    params.set("category", "all");
    params.set("subCategory", "all");
    params.set("startDate", formatLocalDateYMD(dFrom));
    params.set("endDate", formatLocalDateYMD(new Date()));
    params.set("page", "1");
    pushParams(params);
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const statusQuery = statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const catQuery = categoryFilter !== "all" ? `&category=${encodeURIComponent(categoryFilter)}` : "";
      const subCatQuery = subCategoryFilter !== "all" ? `&subCategory=${encodeURIComponent(subCategoryFilter)}` : "";
      const searchPart = searchQuery ? `&search=${encodeURIComponent(searchQuery)}` : "";
      const datePart = `&startDate=${startDateParam}&endDate=${endDateParam}`;
      
      const res = await fetch(`/api/bookings?export=true${statusQuery}${catQuery}${subCatQuery}${searchPart}${datePart}`);
      if (!res.ok) throw new Error("Failed to export bookings");
      const json = await res.json();
      
      const dataRows = json.data || [];
      
      // Define CSV columns
      const headers = [
        "Booking Reference ID",
        "Customer Name",
        "Customer Email",
        "Customer Phone",
        "Offering Category",
        "Session Offering",
        "Session Format",
        "Slot Date",
        "Slot Timing",
        "Booking Status",
        "Feedback Rating",
        "Feedback Comments",
        "Created At"
      ];
      
      const csvRows = [headers.join(",")];
      
      for (const row of dataRows) {
        const slotDateStr = row.slot?.slotDate ? formatDate(row.slot.slotDate) : "Direct coordinated";
        const slotTimingStr = row.slot ? formatTimeRange(row.slot.startTime, row.slot.endTime) : "";
        const formattedCreatedStr = formatDate(row.createdAt);
        
        const values = [
          row.id,
          row.user?.name || "Guest",
          row.user?.email || "",
          row.user?.phone || "",
          row.category?.name || "",
          row.subCategory?.name || "",
          row.selectedFormat || "To be coordinated",
          slotDateStr,
          slotTimingStr,
          row.status || "",
          row.feedback?.rating ? String(row.feedback.rating) : "",
          row.feedback?.rawFeedback || "",
          formattedCreatedStr
        ];
        
        // Escape quotes and commas in CSV fields
        const escaped = values.map(val => {
          const stringified = String(val);
          if (stringified.includes(",") || stringified.includes("\"") || stringified.includes("\n")) {
            return `"${stringified.replace(/"/g, '""')}"`;
          }
          return stringified;
        });
        
        csvRows.push(escaped.join(","));
      }
      
      const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + encodeURIComponent(csvRows.join("\n"));
      const link = document.createElement("a");
      link.setAttribute("href", csvContent);
      
      const catClean = categoryFilter !== "all" ? categoryFilter.replace(/[^a-zA-Z0-9]/g, "_") : "";
      const subCatClean = subCategoryFilter !== "all" ? subCategoryFilter.replace(/[^a-zA-Z0-9]/g, "_") : "";
      
      let filterParts = [];
      if (catClean) filterParts.push(catClean);
      if (subCatClean) filterParts.push(subCatClean);
      filterParts.push(statusFilter);
      
      const filterName = filterParts.join("_").replace(/__+/g, "_").toLowerCase();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `bookings_export_${filterName}_${timestamp}.csv`;
      link.setAttribute("download", filename);
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("CSV export downloaded successfully!");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to export bookings");
    } finally {
      setExporting(false);
    }
  };

  // Perform status transitions (Confirm, Complete, Deny cancellation)
  const executeStatusTransition = async (bookingId: string, nextStatus: BookingRow["status"], additionalData = {}) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus, ...additionalData }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update booking status.");

      toast.success(`Booking status transitioned to ${nextStatus.replace("_", " ")} successfully!`);
      setConfirmStatusUpdate(null);
      fetchBookings(true);
    } catch (err: any) {
      toast.error(err.message || "Status update failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // Submit cancellation (Cancelled)
  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelBooking) return;
    if (!cancelReason.trim()) {
      toast.error("Please supply a cancellation reason to notify the user.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/bookings/${cancelBooking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled", cancellationReason: cancelReason }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to cancel booking.");

      toast.success("Booking cancelled. WhatsApp notifications dispatched.");
      setCancelBooking(null);
      setCancelReason("");
      fetchBookings(true);
    } catch (err: any) {
      toast.error(err.message || "Cancellation failed.");
    } finally {
      setActionLoading(false);
    }
  };

  const statusTone = (s: BookingRow["status"]) =>
    s === "confirmed" ? "success" : s === "completed" ? "info" : s === "cancelled" ? "danger" : "warning";

  const renderActions = (booking: BookingRow) => (
    <div className="inline-flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setViewResponsesBooking(booking)}
        title="View Responses"
        aria-label="View Responses"
      >
        <Eye className="size-4" />
      </Button>

      {booking.status === "confirmed" && booking.slotDate && (
        <Button variant="ghost" size="icon" asChild>
          <a
            href={getGoogleCalendarUrl(booking, true)}
            target="_blank"
            rel="noopener noreferrer"
            title="Add to Google Calendar"
            aria-label="Add to Google Calendar"
          >
            <CalendarPlus className="size-4" />
          </a>
        </Button>
      )}

      {booking.status === "pending" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setConfirmStatusUpdate({ booking, nextStatus: "confirmed" })}
          disabled={actionLoading}
          title="Confirm Booking"
        >
          Confirm
        </Button>
      )}

      {booking.status === "confirmed" && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setConfirmStatusUpdate({ booking, nextStatus: "completed" })}
          disabled={actionLoading}
          title="Mark Completed"
        >
          Complete
        </Button>
      )}

      {booking.status === "cancellation_pending" && (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setConfirmStatusUpdate({ booking, nextStatus: "confirmed" })}
            disabled={actionLoading}
            title="Deny Cancellation"
          >
            Keep
          </Button>
          <Button
            type="button"
            size="sm"
            variant="destructive"
            onClick={() => setCancelBooking(booking)}
            disabled={actionLoading}
            title="Approve Cancellation"
          >
            Cancel
          </Button>
        </>
      )}

      {(booking.status === "pending" || booking.status === "confirmed") && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setCancelBooking(booking)}
          disabled={actionLoading}
          title="Cancel Booking"
          aria-label="Cancel Booking"
          className="text-destructive hover:text-destructive"
        >
          <XCircle className="size-4" />
        </Button>
      )}
    </div>
  );

  const renderStatus = (booking: BookingRow) => (
    <div className="flex flex-col items-start gap-1.5">
      <StatusBadge tone={statusTone(booking.status)} className="capitalize">
        {booking.status.replace("_", " ")}
      </StatusBadge>
      {booking.status === "cancelled" && booking.cancellationReason && (
        <span className="block max-w-[150px] truncate text-xs text-destructive" title={booking.cancellationReason}>
          Reason: {booking.cancellationReason}
        </span>
      )}
    </div>
  );

  const renderSlot = (booking: BookingRow) =>
    booking.slotDate ? (
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 font-medium text-[#1c1f4a]">
          <Calendar className="size-3.5 text-[#b86a16]" />
          {formatDate(booking.slotDate)}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="size-3" />
          {booking.startTime && booking.endTime ? formatTimeRange(booking.startTime, booking.endTime) : ""}
        </div>
      </div>
    ) : (
      <span className="italic text-muted-foreground">Coordinated directly</span>
    );

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Bookings Tracker Queue"
        description="Review registrations, manage statuses, and dispatch confirmations."
        actions={
          <Button
            type="button"
            onClick={handleExportCSV}
            disabled={exporting || bookings.length === 0}
            className="bg-[#b86a16] text-white hover:bg-[#b86a16]/90"
          >
            {exporting ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
            Export Bookings (CSV)
          </Button>
        }
      />

      <Card className="gap-0 p-3 sm:p-4">
        <form
          className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[minmax(180px,1.5fr)_repeat(4,minmax(0,1fr))_auto] xl:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="bookings-search">Search Seekers</Label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="bookings-search"
                type="text"
                placeholder="Search name, email, phone..."
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Category</Label>
            <Select
              value={localCategory}
              onValueChange={(val) => {
                setLocalCategory(val);
                setLocalSubCategory("all");
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.name}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Session Offering</Label>
            <Select value={localSubCategory} onValueChange={setLocalSubCategory}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Offerings" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Offerings</SelectItem>
                {subCategories
                  .filter((sub) => {
                    if (localCategory === "all") return true;
                    const parentCategory = categories.find((c) => c.name === localCategory);
                    return parentCategory ? sub.categoryId === parentCategory.id : true;
                  })
                  .map((sub) => (
                    <SelectItem key={sub.id} value={sub.name}>
                      {sub.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Date range</Label>
            <DateRangePicker value={dateRange} onChange={setDateRange} />
          </div>

          <div className="space-y-1.5">
            <Label>Status</Label>
            <Select value={localStatus} onValueChange={setLocalStatus}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="cancellation_pending">Cancellation Pending</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2 sm:col-span-2 lg:col-span-3 xl:col-span-1">
            <Button type="button" variant="outline" onClick={handleClearFilters} className="flex-1 xl:flex-none">
              Clear
            </Button>
            <Button type="submit" className="flex-1 bg-[#b86a16] text-white hover:bg-[#b86a16]/90 xl:flex-none">
              Apply
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={6} />
      ) : bookings.length === 0 ? (
        <Card>
          <EmptyState
            icon={CheckCircle}
            title="No bookings found"
            description="Try adjusting your search criteria, category/offering, or status filters to locate bookings."
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={pagination} variant="top" />

          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>User / Credentials</TableHead>
                  <TableHead>Offering</TableHead>
                  <TableHead>Timing slot</TableHead>
                  <TableHead>Format / Location</TableHead>
                  <TableHead>Booking Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookings.map((booking) => (
                  <TableRow key={booking.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 font-medium text-[#1c1f4a]">
                          <User className="size-3.5 text-muted-foreground" /> {booking.userName}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Mail className="size-3" /> {booking.userEmail}
                        </div>
                        {booking.userPhone && (
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Phone className="size-3" /> {booking.userPhone}
                          </div>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-medium text-[#1c1f4a]">{booking.subCategoryName}</TableCell>
                    <TableCell>{renderSlot(booking)}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{booking.selectedFormat || "Direct Submission"}</Badge>
                    </TableCell>
                    <TableCell>{renderStatus(booking)}</TableCell>
                    <TableCell className="text-right">{renderActions(booking)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {bookings.map((booking) => (
              <Card key={booking.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="truncate font-medium text-[#1c1f4a]">{booking.userName}</p>
                    <p className="flex items-center gap-1.5 break-all text-xs text-muted-foreground">
                      <Mail className="size-3 shrink-0" /> {booking.userEmail}
                    </p>
                    {booking.userPhone && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Phone className="size-3 shrink-0" /> {booking.userPhone}
                      </p>
                    )}
                  </div>
                  {renderStatus(booking)}
                </div>
                <div className="space-y-2 text-sm">
                  <p className="font-medium text-[#1c1f4a]">{booking.subCategoryName}</p>
                  {renderSlot(booking)}
                  <Badge variant="outline">{booking.selectedFormat || "Direct Submission"}</Badge>
                </div>
                <div className="flex justify-end border-t pt-3">{renderActions(booking)}</div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={!!viewResponsesBooking} onOpenChange={(open) => !open && setViewResponsesBooking(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Booking Questionnaire details</DialogTitle>
            <DialogDescription>Responses submitted by the seeker for this booking.</DialogDescription>
          </DialogHeader>

          {viewResponsesBooking && (
            <div className="max-h-[70vh] space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 gap-4 border-b pb-4 text-sm sm:grid-cols-2">
                <div>
                  <span className="block text-xs font-medium uppercase text-muted-foreground">Customer</span>
                  <span className="font-medium text-[#1c1f4a]">{viewResponsesBooking.userName}</span>
                </div>
                <div>
                  <span className="block text-xs font-medium uppercase text-muted-foreground">Offering session</span>
                  <span className="font-medium text-[#1c1f4a]">{viewResponsesBooking.subCategoryName}</span>
                </div>
              </div>

              <div className="space-y-3">
                <span className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Responses Payload
                </span>

                {sortedQuestions.length > 0 ? (
                  <div className="space-y-3">
                    {sortedQuestions.map((q) => {
                      const answer = viewResponsesBooking.formResponses[q.id];
                      let displayVal = "";
                      if (answer && typeof answer === "object" && !Array.isArray(answer)) {
                        const selected = Array.isArray(answer.selected)
                          ? answer.selected.join(", ")
                          : String(answer.selected);
                        const specify = answer.customValue
                          ? ` (Specified: "${answer.customValue}")`
                          : "";
                        displayVal = `${selected}${specify}`;
                      } else {
                        displayVal = Array.isArray(answer)
                          ? answer.join(", ")
                          : String(answer || "");
                      }

                      return (
                        <div key={q.id} className="space-y-1 rounded-lg border p-3">
                          <span className="text-sm font-medium text-[#1c1f4a]">{q.fieldLabel}</span>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            {answer !== undefined ? (
                              displayVal || <span className="italic">Not answered</span>
                            ) : (
                              <span className="italic">Not answered</span>
                            )}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(viewResponsesBooking.formResponses).map(([key, val]) => (
                      <div key={key} className="space-y-1 rounded-lg border p-3">
                        <span className="text-sm font-medium text-[#1c1f4a]">{allQuestions[key] || `Question ID: ${key}`}</span>
                        <p className="text-sm leading-relaxed text-muted-foreground">{String(val)}</p>
                      </div>
                    ))}
                    {Object.keys(viewResponsesBooking.formResponses).length === 0 && (
                      <span className="text-sm italic text-muted-foreground">No questionnaire answers registered.</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!cancelBooking} onOpenChange={(open) => !open && setCancelBooking(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel Seeker Booking</DialogTitle>
            <DialogDescription>The reason is sent to the seeker via WhatsApp.</DialogDescription>
          </DialogHeader>

          {cancelBooking && (
            <form onSubmit={handleCancelSubmit} className="space-y-4">
              <div className="space-y-1 text-sm">
                <span className="block text-xs font-medium uppercase text-muted-foreground">Seeker name</span>
                <span className="font-medium text-[#1c1f4a]">{cancelBooking.userName}</span>
              </div>

              <div className="space-y-1 text-sm">
                <span className="block text-xs font-medium uppercase text-muted-foreground">Therapy Session</span>
                <span className="font-medium text-[#1c1f4a]">{cancelBooking.subCategoryName}</span>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cancelReason">Reason for Cancellation</Label>
                <Textarea
                  id="cancelReason"
                  rows={4}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  disabled={actionLoading}
                  placeholder="Specify cancellation details (sent to seeker via WhatsApp)..."
                  required
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCancelBooking(null)}
                  disabled={actionLoading}
                >
                  Back
                </Button>
                <Button type="submit" variant="destructive" disabled={actionLoading}>
                  {actionLoading ? <Loader2 className="size-4 animate-spin" /> : "Confirm Cancel"}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmStatusUpdate}
        onOpenChange={(open) => !open && setConfirmStatusUpdate(null)}
        title="Confirm Status Update"
        description={
          <>
            Are you sure you want to transition booking reference for{" "}
            <strong>{confirmStatusUpdate?.booking.userName}</strong> to status{" "}
            <strong className="uppercase">{confirmStatusUpdate?.nextStatus.replace("_", " ")}</strong>?
          </>
        }
        confirmLabel="Confirm"
        onConfirm={() => {
          if (confirmStatusUpdate) {
            executeStatusTransition(confirmStatusUpdate.booking.id, confirmStatusUpdate.nextStatus);
          }
        }}
      />
    </div>
  );
}

export default function BookingsDashboard() {
  return (
    <Suspense fallback={<PageLoader rows={6} />}>
      <BookingsDashboardContent />
    </Suspense>
  );
}
