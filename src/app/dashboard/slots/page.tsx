"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { getJsonOrError } from "@/lib/utils";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import {
  Calendar,
  Clock,
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Play,
  Pause,
  Edit2,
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DatePicker } from "@/components/ui/date-picker";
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

type SlotRow = {
  id: string;
  subCategoryId: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  status: "available" | "booked" | "suspended" | "expired";
  subCategoryName: string;
  locations?: {
    id: string;
    name: string;
    type: string;
    url: string | null;
  }[];
};

type SubCategoryRow = {
  id: string;
  name: string;
  requiresBooking: boolean;
  isActive: boolean;
};

type LocationRow = {
  id: string;
  name: string;
  type: string;
};

const formatDate = (dateStr: string) => {
  return new Date(dateStr).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const formatTime12h = (time24: string) => {
  const [h, m] = time24.split(":");
  const hrs = parseInt(h);
  const ampm = hrs >= 12 ? "PM" : "AM";
  const hour12 = hrs % 12 === 0 ? 12 : hrs % 12;
  return `${hour12}:${m} ${ampm}`;
};

const calculateEndTime = (startTime: string, durationMinutes: number): string => {
  const [hrs, mins] = startTime.split(":").map(Number);
  const totalMinutes = hrs * 60 + mins + durationMinutes;
  const newHrs = Math.floor(totalMinutes / 60) % 24;
  const newMins = totalMinutes % 60;
  return `${String(newHrs).padStart(2, "0")}:${String(newMins).padStart(2, "0")}`;
};

// Generate options for time selects
const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const hour = Math.floor(i / 4);
  const min = (i % 4) * 15 === 0 ? "00" : (i % 4) * 15;
  const hourStr = hour.toString().padStart(2, "0");
  const value = `${hourStr}:${min}`;

  const ampm = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const label = `${hour12}:${min} ${ampm}`;

  return { value, label };
});

function SlotsDashboardContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
 
  const formatLocalDateYMD = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // URL pagination params
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const subCategoryFilter = searchParams.get("subCategory") || "all";
 
  const formatLocalDate = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const getSlotDefaultRange = () => {
    const from = new Date();
    from.setDate(from.getDate() - 5);
    const to = new Date();
    to.setDate(to.getDate() + 25);
    return { from, to };
  };

  const defaultRange = getSlotDefaultRange();
  const defaultFromStr = formatLocalDate(defaultRange.from);
  const defaultToStr = formatLocalDate(defaultRange.to);
 
  const startDateParam = searchParams.get("startDate") || defaultFromStr;
  const endDateParam = searchParams.get("endDate") || defaultToStr;
 
  // Local filter states
  const [localStatus, setLocalStatus] = useState(statusFilter);
  const [localSubCategory, setLocalSubCategory] = useState(subCategoryFilter);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: new Date(startDateParam),
    to: new Date(endDateParam),
  });

  const pushParams = useCallback(
    (params: URLSearchParams, replace = false) => {
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router],
  );

  // Sync local states with URL params
  useEffect(() => {
    setLocalStatus(statusFilter);
    setLocalSubCategory(subCategoryFilter);
    setDateRange({
      from: new Date(startDateParam),
      to: new Date(endDateParam),
    });
  }, [statusFilter, subCategoryFilter, startDateParam, endDateParam]);

  // Data lists
  const [slots, setSlots] = useState<SlotRow[]>([]);
  const [subCategories, setSubCategories] = useState<SubCategoryRow[]>([]);
  const [locationsList, setLocationsList] = useState<LocationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  // Announce slot states
  const [modalOpen, setModalOpen] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [formData, setFormData] = useState({
    subCategoryId: "",
    repeatType: "once" as "once" | "daily" | "weekly",
    slotDate: undefined as Date | undefined,
    startDate: undefined as Date | undefined,
    endDate: undefined as Date | undefined,
    daysOfWeek: [] as number[],
    selectedLocIds: [] as string[],
  });

  const [timingsList, setTimingsList] = useState<{ startTime: string; endTime: string; duration: number }[]>([]);
  const [currStartTime, setCurrStartTime] = useState("09:00");
  const [currDuration, setCurrDuration] = useState("60");

  const [conflictResult, setConflictResult] = useState<{
    createdCount: number;
    skippedCount: number;
    duplicates: { date: string; startTime: string; endTime: string; subCategoryName: string }[];
  } | null>(null);

  // Deletion slot states
  const [deleteSlot, setDeleteSlot] = useState<SlotRow | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);
  const [editingSlot, setEditingSlot] = useState<SlotRow | null>(null);
  const [suspendConfirmSlot, setSuspendConfirmSlot] = useState<SlotRow | null>(null);

  // Fetch Slots
  const fetchSlots = useCallback(async () => {
    try {
      const statusPart =
        statusFilter !== "all" ? `&status=${statusFilter}` : "";
      const subPart =
        subCategoryFilter !== "all"
          ? `&subCategoryId=${subCategoryFilter}`
          : "";
      const datePart = `&startDate=${startDateParam}&endDate=${endDateParam}`;

      const res = await fetch(
        `/api/slots?page=${page}&limit=${limit}${statusPart}${subPart}${datePart}`,
      );
      if (!res.ok) throw new Error("Failed to load slots");
      const json = await res.json();
      setSlots(json.data);
      setPagination(json.pagination);
    } catch (err) {
      console.error(err);
      toast.error("Error loading announced slots");
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, subCategoryFilter, startDateParam, endDateParam]);

  // Fetch helper lists (locations, offerings)
  const fetchHelpers = async () => {
    try {
      // Get sub-categories
      const subRes = await fetch("/api/sub-categories?page=1&limit=200");
      if (subRes.ok) {
        const json = await subRes.json();
        const filtered = json.data.filter(
          (s: SubCategoryRow) => s.requiresBooking,
        );
        setSubCategories(filtered);
        if (filtered.length > 0 && !formData.subCategoryId) {
          setFormData((prev) => ({ ...prev, subCategoryId: filtered[0].id }));
        }
      }

      // Get locations
      const locRes = await fetch("/api/locations?page=1&limit=200");
      if (locRes.ok) {
        const json = await locRes.json();
        setLocationsList(json.data);
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  useEffect(() => {
    fetchHelpers();
  }, []);

  // Real-time updates
  useRealtime(["slots"], () => {
    fetchSlots();
  });

  // Trigger forms
  const handleOpenAnnounce = () => {
    setEditingSlot(null);
    setFormData({
      subCategoryId: subCategories.find((s) => s.isActive)?.id || subCategories[0]?.id || "",
      repeatType: "once",
      slotDate: undefined,
      startDate: undefined,
      endDate: undefined,
      daysOfWeek: [],
      selectedLocIds: [],
    });
    setTimingsList([
      { startTime: "09:00", endTime: "10:00", duration: 60 }
    ]);
    setCurrStartTime("09:00");
    setCurrDuration("60");
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenEdit = (slot: SlotRow) => {
    setEditingSlot(slot);

    const cleanTime = (t: string) => {
      if (!t) return "";
      const parts = t.split(":");
      if (parts.length >= 2) {
        return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
      }
      return t;
    };

    setFormData({
      subCategoryId: slot.subCategoryId,
      repeatType: "once",
      slotDate: new Date(slot.slotDate),
      startDate: undefined,
      endDate: undefined,
      daysOfWeek: [],
      selectedLocIds: slot.locations ? slot.locations.map((l) => l.id) : [],
    });

    const parseTimeToMin = (tStr: string) => {
      const [h, m] = tStr.split(":").map(Number);
      return h * 60 + m;
    };
    const diff = parseTimeToMin(slot.endTime) - parseTimeToMin(slot.startTime);

    setTimingsList([
      {
        startTime: cleanTime(slot.startTime),
        endTime: cleanTime(slot.endTime),
        duration: diff > 0 ? diff : 60,
      }
    ]);
    setCurrStartTime(cleanTime(slot.startTime));
    setCurrDuration(String(diff > 0 ? diff : 60));
    setFormError("");
    setModalOpen(true);
  };

  // Submit Slot
  const handleAnnounceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    if (!formData.subCategoryId) {
      setFormError("Please select a sub-category offering.");
      return;
    }
    if (formData.selectedLocIds.length === 0) {
      setFormError("Please select at least one format location.");
      return;
    }
    if (formData.repeatType === "once" && !formData.slotDate) {
      setFormError("Please select a date for the slot.");
      return;
    }
    if ((formData.repeatType === "daily" || formData.repeatType === "weekly") && (!formData.startDate || !formData.endDate)) {
      setFormError("Please select a start and end date range.");
      return;
    }
    if (formData.repeatType === "weekly" && formData.daysOfWeek.length === 0) {
      setFormError("Please select at least one weekday.");
      return;
    }
    if (timingsList.length === 0) {
      setFormError("Please add at least one timings slot.");
      return;
    }

    setFormLoading(true);

    const formattedDate = formData.slotDate ? `${formData.slotDate.getFullYear()}-${String(formData.slotDate.getMonth() + 1).padStart(2, "0")}-${String(formData.slotDate.getDate()).padStart(2, "0")}` : undefined;
    const formattedStart = formData.startDate ? `${formData.startDate.getFullYear()}-${String(formData.startDate.getMonth() + 1).padStart(2, "0")}-${String(formData.startDate.getDate()).padStart(2, "0")}` : undefined;
    const formattedEnd = formData.endDate ? `${formData.endDate.getFullYear()}-${String(formData.endDate.getMonth() + 1).padStart(2, "0")}-${String(formData.endDate.getDate()).padStart(2, "0")}` : undefined;

    try {
      const url = editingSlot ? `/api/slots/${editingSlot.id}` : "/api/slots";
      const method = editingSlot ? "PATCH" : "POST";
      const payload = editingSlot
        ? {
            subCategoryId: formData.subCategoryId,
            slotDate: formattedDate,
            startTime: timingsList[0]?.startTime,
            endTime: timingsList[0]?.endTime,
            locationIds: formData.selectedLocIds,
          }
        : {
            subCategoryId: formData.subCategoryId,
            locationIds: formData.selectedLocIds,
            repeatType: formData.repeatType,
            slotDate: formattedDate,
            startDate: formattedStart,
            endDate: formattedEnd,
            daysOfWeek: formData.daysOfWeek,
            timings: timingsList.map((t) => ({ startTime: t.startTime, endTime: t.endTime })),
          };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to submit timings slot.");
      }

      if (!editingSlot && json.skippedCount > 0) {
        setConflictResult(json);
      } else {
        toast.success(editingSlot ? "Timings slot updated successfully!" : "Timings slot announced successfully!");
      }

      setModalOpen(false);
      setEditingSlot(null);
      fetchSlots();
    } catch (err: any) {
      setFormError(err.message || "An unexpected database error occurred.");
    } finally {
      setFormLoading(false);
    }
  };

  // Delete slot handler
  const handleConfirmDelete = async () => {
    if (!deleteSlot) return;
    try {
      const res = await fetch(`/api/slots/${deleteSlot.id}`, {
        method: "DELETE",
      });
      const json = await getJsonOrError(res, "Failed to delete slot.");

      toast.success("Timings slot deleted successfully.");
      fetchSlots();
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This slot cannot be deleted because it is already referenced by existing bookings. Please reassign or cancel those bookings first.");
      } else {
        toast.error(err.message || "Failed to delete slot.");
      }
    } finally {
      setDeleteSlot(null);
    }
  };

  const handleToggleStatus = async (slot: SlotRow) => {
    const newStatus =
      slot.status === "suspended" || slot.status === "expired"
        ? "available"
        : "suspended";
    try {
      const res = await fetch(`/api/slots/${slot.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const json = await getJsonOrError(res, "Failed to update slot status.");

      toast.success(
        newStatus === "suspended"
          ? "Timings slot suspended successfully."
          : "Timings slot opened again successfully."
      );
      fetchSlots();
    } catch (err: any) {
      toast.error(err.message || "Failed to update slot status.");
    }
  };

  const handleCheckboxChange = (locId: string, checked: boolean) => {
    setFormData((prev) => {
      let list = [...prev.selectedLocIds];
      if (checked) {
        list.push(locId);
      } else {
        list = list.filter((id) => id !== locId);
      }
      return { ...prev, selectedLocIds: list };
    });
  };

  const disableBeforeTomorrow = (d: Date) => {
    const tomorrow = new Date();
    tomorrow.setHours(0, 0, 0, 0);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return d < tomorrow;
  };

  const disableBeforeStartDate = (d: Date) => {
    if (!formData.startDate) {
      return disableBeforeTomorrow(d);
    }
    const start = new Date(formData.startDate);
    start.setHours(0, 0, 0, 0);
    return d <= start;
  };

  const handleStartDateChange = (d: Date | undefined) => {
    setFormData((prev) => {
      const nextData = { ...prev, startDate: d };
      if (d && prev.endDate && prev.endDate <= d) {
        nextData.endDate = undefined;
      }
      return nextData;
    });
  };

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("status", localStatus);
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
    setLocalStatus("all");
    setLocalSubCategory("all");
    const dRange = getSlotDefaultRange();
    setDateRange(dRange);

    const params = new URLSearchParams(searchParams.toString());
    params.set("status", "all");
    params.set("subCategory", "all");
    params.set("startDate", formatLocalDateYMD(dRange.from));
    params.set("endDate", formatLocalDateYMD(dRange.to));
    params.set("page", "1");
    pushParams(params);
  };

  const statusTone = (status: SlotRow["status"]) =>
    status === "booked"
      ? "success"
      : status === "suspended"
        ? "danger"
        : status === "expired"
          ? "neutral"
          : "info";

  const locationsText = (slot: SlotRow) =>
    slot.locations && slot.locations.length > 0
      ? slot.locations.map((loc) => `${loc.name} (${(loc.type || "").toUpperCase()})`).join(", ")
      : "";

  const slotStatusBadge = (slot: SlotRow) => (
    <StatusBadge tone={statusTone(slot.status)} className="capitalize">
      {slot.status}
    </StatusBadge>
  );

  const slotActions = (slot: SlotRow) => {
    if (slot.status === "booked") {
      return <span className="text-xs italic text-muted-foreground">Booked</span>;
    }
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Slot actions">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => handleOpenEdit(slot)}>
            <Edit2 /> Edit
          </DropdownMenuItem>
          {slot.status === "available" && (
            <DropdownMenuItem onClick={() => setSuspendConfirmSlot(slot)}>
              <Pause /> Suspend
            </DropdownMenuItem>
          )}
          {(slot.status === "suspended" || slot.status === "expired") && (
            <DropdownMenuItem onClick={() => handleToggleStatus(slot)}>
              <Play /> Open again
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() => setDeleteSlot(slot)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const durationOptions = (
    <>
      <SelectItem value="15">15 mins</SelectItem>
      <SelectItem value="30">30 mins</SelectItem>
      <SelectItem value="45">45 mins</SelectItem>
      <SelectItem value="60">1 hr</SelectItem>
      <SelectItem value="75">1 hr 15 mins</SelectItem>
      <SelectItem value="90">1 hr 30 mins</SelectItem>
      <SelectItem value="105">1 hr 45 mins</SelectItem>
      <SelectItem value="120">2 hrs</SelectItem>
    </>
  );

  const hasFilters =
    statusFilter !== "all" ||
    subCategoryFilter !== "all" ||
    startDateParam !== defaultFromStr ||
    endDateParam !== defaultToStr;

  return (
    <div className="w-full">
      <PageHeader
        title="Announce Slots"
        description="Announce available session times and prevent timing conflicts in real time."
        actions={
          <Button onClick={handleOpenAnnounce}>
            <Plus /> Announce timings
          </Button>
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:flex lg:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="min-w-0 space-y-1.5 lg:flex-1">
            <Label>Offering sub-category</Label>
            <Select value={localSubCategory} onValueChange={setLocalSubCategory}>
              <SelectTrigger className="w-full" aria-label="Filter by offering">
                <SelectValue placeholder="All offerings" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All offerings</SelectItem>
                {subCategories.map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {sub.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 lg:w-48">
            <Label>Booking status</Label>
            <Select value={localStatus} onValueChange={setLocalStatus}>
              <SelectTrigger className="w-full" aria-label="Filter by status">
                <SelectValue placeholder="All status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All status</SelectItem>
                <SelectItem value="available">Available only</SelectItem>
                <SelectItem value="booked">Booked only</SelectItem>
                <SelectItem value="suspended">Suspended only</SelectItem>
                <SelectItem value="expired">Expired only</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-0 space-y-1.5 lg:w-60">
            <Label>Date range</Label>
            <DateRangePicker value={dateRange} onChange={setDateRange} />
          </div>

          <div className="flex gap-2 sm:col-span-2 lg:col-span-1">
            {hasFilters && (
              <Button type="button" variant="ghost" onClick={handleClearFilters}>
                Clear
              </Button>
            )}
            <Button type="submit" className="flex-1 lg:flex-none">
              Apply
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : slots.length === 0 ? (
        <Card>
          <EmptyState
            icon={Calendar}
            title="No slots found"
            description="Try adjusting your filters or date range to locate timing slots."
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : (
                <Button onClick={handleOpenAnnounce}>
                  <Plus /> Announce timings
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
                  <TableHead className="px-4">Offering sub-category</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Timing block</TableHead>
                  <TableHead>Format options</TableHead>
                  <TableHead>Booking status</TableHead>
                  <TableHead className="w-16 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {slots.map((slot) => (
                  <TableRow key={slot.id}>
                    <TableCell className="px-4 py-3 text-sm font-medium">
                      {slot.subCategoryName}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDate(slot.slotDate)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <span className="flex items-center gap-1.5">
                        <Clock className="size-3.5 text-[#b86a16]" />
                        {formatTime12h(slot.startTime)} - {formatTime12h(slot.endTime)}
                      </span>
                    </TableCell>
                    <TableCell
                      className="max-w-[220px] truncate text-sm text-muted-foreground"
                      title={locationsText(slot)}
                    >
                      {locationsText(slot) || <span className="italic">None selected</span>}
                    </TableCell>
                    <TableCell>{slotStatusBadge(slot)}</TableCell>
                    <TableCell className="pr-4 text-right">{slotActions(slot)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {slots.map((slot) => (
              <Card key={slot.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#1c1f4a]">
                      {slot.subCategoryName}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDate(slot.slotDate)}</p>
                  </div>
                  {slotActions(slot)}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm">
                    <Clock className="size-3.5 text-[#b86a16]" />
                    {formatTime12h(slot.startTime)} - {formatTime12h(slot.endTime)}
                  </span>
                  {slotStatusBadge(slot)}
                </div>
                <p className="text-xs text-muted-foreground">
                  {locationsText(slot) || <span className="italic">No format selected</span>}
                </p>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog
        open={modalOpen}
        onOpenChange={(open) => {
          setModalOpen(open);
          if (!open) setEditingSlot(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editingSlot ? "Edit timings slot" : "Announce timings slot"}</DialogTitle>
            <DialogDescription>
              {editingSlot
                ? "Update the date, time or formats for this slot."
                : "Choose an offering, dates, timings and formats to publish."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleAnnounceSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Offering session</Label>
              <Select
                value={formData.subCategoryId}
                onValueChange={(val) => setFormData({ ...formData, subCategoryId: val })}
                disabled={formLoading}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select offering" />
                </SelectTrigger>
                <SelectContent>
                  {subCategories
                    .filter((sub) => sub.isActive)
                    .map((sub) => (
                      <SelectItem key={sub.id} value={sub.id}>
                        {sub.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            {!editingSlot && (
              <div className="space-y-1.5">
                <Label>Repeat pattern</Label>
                <Select
                  value={formData.repeatType}
                  onValueChange={(val: "once" | "daily" | "weekly") =>
                    setFormData({ ...formData, repeatType: val })
                  }
                  disabled={formLoading}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="once">One-time</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {editingSlot || formData.repeatType === "once" ? (
              <div className="space-y-1.5">
                <Label className="block">Slot date</Label>
                <DatePicker
                  value={formData.slotDate}
                  onChange={(d) => setFormData({ ...formData, slotDate: d })}
                  disabled={formLoading}
                  disabledDates={disableBeforeTomorrow}
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="block">Start date</Label>
                  <DatePicker
                    value={formData.startDate}
                    onChange={handleStartDateChange}
                    disabled={formLoading}
                    disabledDates={disableBeforeTomorrow}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="block">End date</Label>
                  <DatePicker
                    value={formData.endDate}
                    onChange={(d) => setFormData({ ...formData, endDate: d })}
                    disabled={formLoading}
                    disabledDates={disableBeforeStartDate}
                  />
                </div>
              </div>
            )}

            {!editingSlot && formData.repeatType === "weekly" && (
              <div className="space-y-2">
                <Label className="block">Days of the week</Label>
                <div className="grid grid-cols-4 gap-2 rounded-lg border p-3">
                  {[
                    { label: "Sun", val: 0 },
                    { label: "Mon", val: 1 },
                    { label: "Tue", val: 2 },
                    { label: "Wed", val: 3 },
                    { label: "Thu", val: 4 },
                    { label: "Fri", val: 5 },
                    { label: "Sat", val: 6 },
                  ].map((day) => (
                    <label
                      key={day.val}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={formData.daysOfWeek.includes(day.val)}
                        onCheckedChange={(checked) => {
                          const updated =
                            checked === true
                              ? [...formData.daysOfWeek, day.val]
                              : formData.daysOfWeek.filter((d) => d !== day.val);
                          setFormData({ ...formData, daysOfWeek: updated });
                        }}
                        disabled={formLoading}
                      />
                      <span>{day.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {editingSlot ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Start time</Label>
                  <Select
                    value={timingsList[0]?.startTime || "09:00"}
                    onValueChange={(val) => {
                      const updated = [...timingsList];
                      if (updated[0]) {
                        updated[0].startTime = val;
                        updated[0].endTime = calculateEndTime(val, updated[0].duration);
                      }
                      setTimingsList(updated);
                    }}
                    disabled={formLoading}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-48">
                      {TIME_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Duration</Label>
                  <Select
                    value={String(timingsList[0]?.duration || 60)}
                    onValueChange={(val) => {
                      const updated = [...timingsList];
                      const dur = parseInt(val);
                      if (updated[0]) {
                        updated[0].duration = dur;
                        updated[0].endTime = calculateEndTime(updated[0].startTime, dur);
                      }
                      setTimingsList(updated);
                    }}
                    disabled={formLoading}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>{durationOptions}</SelectContent>
                  </Select>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <Label className="block">Timings list</Label>

                <div className="max-h-36 space-y-1.5 overflow-y-auto">
                  {timingsList.map((t, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border bg-muted/30 py-1.5 pl-3 pr-1.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-x-2">
                        <Clock className="size-3.5 text-[#b86a16]" />
                        <span>
                          {formatTime12h(t.startTime)} - {formatTime12h(t.endTime)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          ({t.duration >= 60 ? `${Math.floor(t.duration / 60)}h ${t.duration % 60}m`.replace(" 0m", "") : `${t.duration} mins`})
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Remove timing"
                        onClick={() => {
                          setTimingsList(timingsList.filter((_, i) => i !== idx));
                        }}
                        disabled={formLoading}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  ))}
                  {timingsList.length === 0 && (
                    <p className="text-sm italic text-muted-foreground">
                      No timings slots added yet.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_auto]">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Start time</Label>
                    <Select value={currStartTime} onValueChange={setCurrStartTime} disabled={formLoading}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="max-h-48">
                        {TIME_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Duration</Label>
                    <Select value={currDuration} onValueChange={setCurrDuration} disabled={formLoading}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>{durationOptions}</SelectContent>
                    </Select>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="col-span-2 sm:col-span-1"
                    onClick={() => {
                      const durationMin = parseInt(currDuration);
                      const computedEndTime = calculateEndTime(currStartTime, durationMin);

                      // Check for overlaps in the timingsList
                      const overlaps = timingsList.some((t) => {
                        return currStartTime < t.endTime && computedEndTime > t.startTime;
                      });

                      if (overlaps) {
                        toast.error("This timing slot overlaps with an already added timing in the list.");
                        return;
                      }

                      setTimingsList([
                        ...timingsList,
                        {
                          startTime: currStartTime,
                          endTime: computedEndTime,
                          duration: durationMin,
                        },
                      ]);
                    }}
                    disabled={formLoading}
                  >
                    <Plus /> Add
                  </Button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <Label className="block">Formats &amp; locations</Label>
              <div className="max-h-36 space-y-2.5 overflow-y-auto rounded-lg border p-3">
                {locationsList.map((loc) => (
                  <label key={loc.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <Checkbox
                      checked={formData.selectedLocIds.includes(loc.id)}
                      onCheckedChange={(checked) =>
                        handleCheckboxChange(loc.id, checked === true)
                      }
                      disabled={formLoading}
                    />
                    <span>
                      {loc.name}{" "}
                      <span className="text-xs uppercase text-muted-foreground">({loc.type})</span>
                    </span>
                  </label>
                ))}
                {locationsList.length === 0 && (
                  <span className="text-sm italic text-muted-foreground">
                    No active offline locations or online meetings configured in directory.
                  </span>
                )}
              </div>
            </div>

            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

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
                {formLoading ? (
                  <Loader2 className="animate-spin" />
                ) : editingSlot ? (
                  "Save changes"
                ) : (
                  "Publish slot"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!conflictResult} onOpenChange={(open) => !open && setConflictResult(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[550px]">
          <DialogHeader>
            <DialogTitle>Timing slots conflicted</DialogTitle>
            <DialogDescription>
              Some slots overlapped with existing sessions and were skipped.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <p className="text-sm leading-relaxed">
              Successfully announced{" "}
              <span className="font-semibold text-[#b86a16]">{conflictResult?.createdCount}</span>{" "}
              slot(s). Skipped{" "}
              <span className="font-semibold text-destructive">{conflictResult?.skippedCount}</span>{" "}
              slot(s) because they overlap with existing sessions.
            </p>

            <div className="space-y-2">
              <Label className="block">Skipped overlapping slots</Label>
              <div className="max-h-60 divide-y overflow-y-auto rounded-lg border">
                {conflictResult?.duplicates.map((dup, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <div className="space-y-1">
                      <div className="font-medium">{formatDate(dup.date)}</div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="size-3 text-[#b86a16]" />
                        {formatTime12h(dup.startTime)} - {formatTime12h(dup.endTime)}
                      </div>
                    </div>
                    <StatusBadge tone="warning" className="shrink-0">
                      {dup.subCategoryName}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setConflictResult(null)}>Acknowledge</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleteSlot}
        onOpenChange={(open) => !open && setDeleteSlot(null)}
        tone="destructive"
        title="Delete this timings slot?"
        description="This permanently deletes the announced session timing slot. Users will no longer be able to select or book it."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />

      <ConfirmDialog
        open={!!blockedDeleteReason}
        onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
        tone="warning"
        title="Deletion blocked"
        description={blockedDeleteReason}
        confirmLabel="Close"
        cancelLabel="Dismiss"
        onConfirm={() => setBlockedDeleteReason(null)}
      />

      <ConfirmDialog
        open={!!suspendConfirmSlot}
        onOpenChange={(open) => !open && setSuspendConfirmSlot(null)}
        tone="warning"
        icon={Pause}
        title="Suspend this timings slot?"
        description="Users will not be able to book this slot while it is suspended."
        confirmLabel="Suspend"
        onConfirm={() => {
          if (suspendConfirmSlot) {
            handleToggleStatus(suspendConfirmSlot);
            setSuspendConfirmSlot(null);
          }
        }}
      />
    </div>
  );
}

export default function SlotsDashboard() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <SlotsDashboardContent />
    </Suspense>
  );
}
