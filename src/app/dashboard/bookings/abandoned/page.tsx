"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DateRange } from "react-day-picker";
import {
  Calendar,
  Clock,
  Loader2,
  Eye,
  Phone,
  Mail,
  Download,
  AlertTriangle,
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
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { formatDate, formatTimeRange } from "@/lib/format";

type AbandonedBookingRow = {
  id: string;
  selectedFormat: string | null;
  formResponses: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
  };
  category: {
    id: string;
    name: string;
  };
  subCategory: {
    id: string;
    name: string;
  };
  slot: {
    id: string;
    slotDate: string;
    startTime: string;
    endTime: string;
  } | null;
  location: {
    id: string;
    name: string;
  } | null;
};

function AbandonedBookingsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
 
  const formatLocalDateYMD = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  // URL Query Params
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
 
  // Local state for filters (Do not auto-apply)
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localCategory, setLocalCategory] = useState(categoryFilter);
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

  // Sync URL search parameters
  // Sync local inputs when URL filter parameters change
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalCategory(categoryFilter);
    setLocalSubCategory(subCategoryFilter);
    setDateRange({
      from: new Date(startDateParam),
      to: new Date(endDateParam),
    });
  }, [searchQuery, categoryFilter, subCategoryFilter, startDateParam, endDateParam]);

  // Data states
  const [leads, setLeads] = useState<AbandonedBookingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [categories, setCategories] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [subCategories, setSubCategories] = useState<
    { id: string; name: string; categoryId: string }[]
  >([]);
  const [allQuestions, setAllQuestions] = useState<Record<string, string>>({});
  const [sortedQuestions, setSortedQuestions] = useState<any[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });

  const [viewLeadDetails, setViewLeadDetails] =
    useState<AbandonedBookingRow | null>(null);

  // Fetch target offering custom questions layout when viewing details
  useEffect(() => {
    if (!viewLeadDetails) {
      setSortedQuestions([]);
      return;
    }
    const fetchSortedQuestions = async () => {
      try {
        const res = await fetch(
          `/api/sub-categories/${viewLeadDetails.subCategory.id}/questions`,
        );
        if (res.ok) {
          const json = await res.json();
          setSortedQuestions(json.data || []);
        }
      } catch (err) {
        console.error("Failed to load offering questions:", err);
      }
    };
    fetchSortedQuestions();
  }, [viewLeadDetails]);

  // Load configs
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
        console.error("Failed to load category filters/questions:", err);
      }
    };
    fetchConfig();
  }, []);

  // Fetch leads
  const fetchLeads = useCallback(
    async (isSilent = false) => {
      if (!isSilent) setLoading(true);
      try {
        const searchPart = searchQuery
          ? `&search=${encodeURIComponent(searchQuery)}`
          : "";
        const catObj = categories.find((c) => c.name === categoryFilter);
        const catPart = catObj ? `&categoryId=${catObj.id}` : "";
        const subObj = subCategories.find((s) => s.name === subCategoryFilter);
        const subPart = subObj ? `&subCategoryId=${subObj.id}` : "";

        const datePart = `&startDate=${startDateParam}&endDate=${endDateParam}`;
 
        const res = await fetch(
          `/api/bookings/abandoned?page=${page}&limit=${limit}${searchPart}${catPart}${subPart}${datePart}`,
        );
        if (!res.ok) throw new Error("Failed to load draft bookings");
        const json = await res.json();
        setLeads(json.data || []);
        setPagination(json.pagination);
      } catch (err) {
        console.error("Error loading leads queue:", err);
        toast.error("Error loading interested pending leads queue");
      } finally {
        setLoading(false);
      }
    },
    [
      categories,
      subCategories,
      categoryFilter,
      subCategoryFilter,
      searchQuery,
      page,
      limit,
      startDateParam,
      endDateParam,
    ],
  );

  useEffect(() => {
    fetchLeads(true);
  }, [fetchLeads]);

  // Real-time listener
  useRealtime(["booking_drafts"], () => fetchLeads(true));

  const handleLocalCategoryChange = (val: string) => {
    setLocalCategory(val);
    const catObj = categories.find((c) => c.name === val);
    if (catObj && localSubCategory !== "all") {
      const belongs = subCategories.some(
        (s) => s.name === localSubCategory && s.categoryId === catObj.id,
      );
      if (!belongs) {
        setLocalSubCategory("all");
      }
    } else {
      setLocalSubCategory("all");
    }
  };

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", localSearch.trim());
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
      const searchPart = searchQuery
        ? `&search=${encodeURIComponent(searchQuery)}`
        : "";
      const catObj = categories.find((c) => c.name === categoryFilter);
      const catPart = catObj ? `&categoryId=${catObj.id}` : "";
      const subObj = subCategories.find((s) => s.name === subCategoryFilter);
      const subPart = subObj ? `&subCategoryId=${subObj.id}` : "";
      const datePart = `&startDate=${startDateParam}&endDate=${endDateParam}`;
 
      const res = await fetch(
        `/api/bookings/abandoned?export=true${searchPart}${catPart}${subPart}${datePart}`,
      );
      if (!res.ok) throw new Error("Failed to export leads");
      const json = await res.json();
      const dataRows: AbandonedBookingRow[] = json.data || [];

      // Define columns
      const headers = [
        "Lead Reference ID",
        "Seeker Name",
        "Seeker Email",
        "Seeker Phone",
        "Offering Category",
        "Session Offering",
        "Selected Format",
        "Selected Location",
        "Slot Date",
        "Slot Time",
        "Last Draft Update",
        "Incomplete Responses Data",
      ];

      const csvRows = [headers.join(",")];

      for (const row of dataRows) {
        const slotDateStr = row.slot?.slotDate
          ? formatDate(row.slot.slotDate)
          : "Not selected yet";
        const slotTimingStr = row.slot
          ? formatTimeRange(row.slot.startTime, row.slot.endTime)
          : "";
        const formattedUpdateStr = formatDate(row.updatedAt);
        const formatStr = row.selectedFormat || "Not selected yet";
        const locationStr = row.location?.name || "Not selected yet";

        // Construct readable responses dump string
        const responsesDump: string[] = [];
        Object.entries(row.formResponses || {}).forEach(([qId, val]) => {
          const qLabel = allQuestions[qId] || "Question";
          let ansStr = "";
          if (val && typeof val === "object") {
            const selectedOpt = Array.isArray(val.selected)
              ? val.selected.join(", ")
              : String(val.selected);
            const specifyVal = val.customValue
              ? ` (Specified: ${val.customValue})`
              : "";
            ansStr = `${selectedOpt}${specifyVal}`;
          } else {
            ansStr = Array.isArray(val) ? val.join(", ") : String(val || "");
          }
          responsesDump.push(`${qLabel}: ${ansStr}`);
        });

        const values = [
          row.id,
          row.user?.name || "",
          row.user?.email || "",
          row.user?.phone || "",
          row.category?.name || "",
          row.subCategory?.name || "",
          formatStr,
          locationStr,
          slotDateStr,
          slotTimingStr,
          formattedUpdateStr,
          responsesDump.join(" | "),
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
        "data:text/csv;charset=utf-8,\uFEFF" +
        encodeURIComponent(csvRows.join("\n"));
      const link = document.createElement("a");
      link.setAttribute("href", csvContent);

      const catClean =
        categoryFilter !== "all"
          ? categoryFilter.replace(/[^a-zA-Z0-9]/g, "_")
          : "";
      const subCatClean =
        subCategoryFilter !== "all"
          ? subCategoryFilter.replace(/[^a-zA-Z0-9]/g, "_")
          : "";
      let filterParts = ["interested_pending_leads"];
      if (catClean) filterParts.push(catClean);
      if (subCatClean) filterParts.push(subCatClean);

      const filterName = filterParts
        .join("_")
        .replace(/__+/g, "_")
        .toLowerCase();
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `${filterName}_${timestamp}.csv`;

      link.setAttribute("download", filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Interested pending leads CSV downloaded successfully!");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to export draft bookings list");
    } finally {
      setExporting(false);
    }
  };

  // Filter subcategories dynamically based on local category choice
  const activeCategoryId = categories.find((c) => c.name === localCategory)?.id;
  const filteredSubCategoriesOptions = activeCategoryId
    ? subCategories.filter((s) => s.categoryId === activeCategoryId)
    : subCategories;

  const hasFilters =
    !!searchQuery || categoryFilter !== "all" || subCategoryFilter !== "all";

  const formatAnswer = (answer: any) => {
    if (answer && typeof answer === "object" && !Array.isArray(answer)) {
      const selected = Array.isArray(answer.selected)
        ? answer.selected.join(", ")
        : String(answer.selected);
      const specify = answer.customValue
        ? ` (Specified: "${answer.customValue}")`
        : "";
      return `${selected}${specify}`;
    }
    return Array.isArray(answer) ? answer.join(", ") : String(answer || "");
  };

  const answerBlock = (key: string, label: string, answer: any) => {
    const displayVal = formatAnswer(answer);
    return (
      <div key={key} className="pt-3 first:pt-0">
        <span className="block text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">
          {displayVal || (
            <span className="italic text-muted-foreground">Left empty</span>
          )}
        </p>
      </div>
    );
  };

  const viewButton = (row: AbandonedBookingRow) => (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={() => setViewLeadDetails(row)}
      aria-label="View entered responses"
      title="View entered responses"
    >
      <Eye />
    </Button>
  );

  const notSelected = (
    <span className="italic text-muted-foreground">Not selected yet</span>
  );

  return (
    <div className="w-full">
      <PageHeader
        title="Interested Pending Leads"
        description="View draft registrations where seekers entered form details or selected slots but dropped out before final payment submission."
        actions={
          <Button
            onClick={handleExportCSV}
            disabled={exporting || leads.length === 0}
          >
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            Export leads (CSV)
          </Button>
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_14rem_14rem_auto] xl:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="space-y-1.5 sm:col-span-2 xl:col-span-1">
            <Label htmlFor="lead-search">Search seekers</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="lead-search"
                type="search"
                placeholder="Search name, email, or phone…"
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
              onValueChange={handleLocalCategoryChange}
            >
              <SelectTrigger className="w-full" aria-label="Filter by category">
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
            <Label>Offering</Label>
            <Select
              value={localSubCategory}
              onValueChange={(val) => setLocalSubCategory(val)}
            >
              <SelectTrigger className="w-full" aria-label="Filter by offering">
                <SelectValue placeholder="All Offerings" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Offerings</SelectItem>
                {filteredSubCategoriesOptions.map((s) => (
                  <SelectItem key={s.id} value={s.name}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Date range</Label>
            <DateRangePicker value={dateRange} onChange={setDateRange} />
          </div>

          <div className="flex gap-2 sm:col-span-2 xl:col-span-1">
            <Button
              type="button"
              variant="ghost"
              onClick={handleClearFilters}
              className="flex-1 xl:flex-none"
            >
              Clear
            </Button>
            <Button type="submit" className="flex-1 xl:flex-none">
              <Search /> Apply
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={5} />
      ) : leads.length === 0 ? (
        <Card>
          <EmptyState
            icon={AlertTriangle}
            title="No interested pending leads found"
            description={
              hasFilters
                ? "Try resetting filters or checking back later."
                : "Try changing the date range or checking back later."
            }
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
                  <TableHead className="px-4">Seeker</TableHead>
                  <TableHead>Offering</TableHead>
                  <TableHead>Format</TableHead>
                  <TableHead>Selected slot</TableHead>
                  <TableHead>Last active</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leads.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="px-4 py-3">
                      <p className="max-w-[200px] truncate text-sm font-medium">
                        {row.user?.name}
                      </p>
                      <div className="mt-0.5 flex flex-col gap-0.5 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Mail className="size-3 shrink-0" />
                          {row.user?.email}
                        </span>
                        {row.user?.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="size-3 shrink-0" />
                            {row.user.phone}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[#b86a16]">
                        {row.category?.name}
                      </Badge>
                      <p className="mt-1 max-w-[200px] truncate text-sm font-medium">
                        {row.subCategory?.name}
                      </p>
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.selectedFormat ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="capitalize">{row.selectedFormat}</span>
                          {row.location?.name && (
                            <span className="text-xs text-muted-foreground">
                              {row.location.name}
                            </span>
                          )}
                        </div>
                      ) : (
                        notSelected
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {row.slot ? (
                        <div className="space-y-0.5">
                          <span className="flex items-center gap-1.5 font-medium">
                            <Calendar className="size-3.5 text-[#b86a16]" />
                            {formatDate(row.slot.slotDate)}
                          </span>
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="size-3.5" />
                            {formatTimeRange(row.slot.startTime, row.slot.endTime)}
                          </span>
                        </div>
                      ) : (
                        notSelected
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {formatDate(row.updatedAt)}
                    </TableCell>
                    <TableCell className="pr-4 text-right">
                      {viewButton(row)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {leads.map((row) => (
              <Card key={row.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {row.user?.name}
                    </p>
                    <div className="mt-0.5 flex flex-col gap-0.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1 break-all">
                        <Mail className="size-3 shrink-0" />
                        {row.user?.email}
                      </span>
                      {row.user?.phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="size-3 shrink-0" />
                          {row.user.phone}
                        </span>
                      )}
                    </div>
                  </div>
                  {viewButton(row)}
                </div>
                <div>
                  <Badge variant="outline" className="text-[#b86a16]">
                    {row.category?.name}
                  </Badge>
                  <p className="mt-1 text-sm font-medium">
                    {row.subCategory?.name}
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Format</dt>
                    <dd>
                      {row.selectedFormat ? (
                        <>
                          <span className="capitalize">{row.selectedFormat}</span>
                          {row.location?.name && (
                            <span className="block text-xs text-muted-foreground">
                              {row.location.name}
                            </span>
                          )}
                        </>
                      ) : (
                        notSelected
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Slot</dt>
                    <dd>
                      {row.slot ? (
                        <>
                          <span className="block font-medium">
                            {formatDate(row.slot.slotDate)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {formatTimeRange(row.slot.startTime, row.slot.endTime)}
                          </span>
                        </>
                      ) : (
                        notSelected
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  Last active {formatDate(row.updatedAt)}
                </p>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog
        open={!!viewLeadDetails}
        onOpenChange={(open) => !open && setViewLeadDetails(null)}
      >
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Seeker draft registration responses</DialogTitle>
            <DialogDescription>
              What the seeker entered before leaving the registration.
            </DialogDescription>
          </DialogHeader>

          {viewLeadDetails && (
            <div className="max-h-[60vh] space-y-4 overflow-y-auto">
              <div className="space-y-2 rounded-lg border p-4">
                <p className="text-sm font-semibold">Customer details</p>
                <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-xs text-muted-foreground">Name</dt>
                    <dd className="font-medium">{viewLeadDetails.user?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Email</dt>
                    <dd className="break-all font-medium">
                      {viewLeadDetails.user?.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Phone</dt>
                    <dd className="font-medium">
                      {viewLeadDetails.user?.phone || "N/A"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Last active</dt>
                    <dd className="font-medium">
                      {formatDate(viewLeadDetails.updatedAt)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-3">
                <p className="border-b pb-1 text-sm font-semibold">
                  Entered form answers
                </p>

                {Object.keys(viewLeadDetails.formResponses || {}).length === 0 ? (
                  <p className="py-6 text-center text-sm italic text-muted-foreground">
                    No questions answered in this draft yet.
                  </p>
                ) : (
                  <div className="space-y-3 divide-y">
                    {sortedQuestions.length > 0
                      ? sortedQuestions.map((q) => {
                          const answer = viewLeadDetails.formResponses[q.id];
                          if (answer === undefined) return null;
                          return answerBlock(q.id, q.fieldLabel, answer);
                        })
                      : // Fallback listing unsorted if questions config not loaded yet
                        Object.entries(viewLeadDetails.formResponses).map(
                          ([qId, answer]) =>
                            answerBlock(qId, allQuestions[qId] || "Question", answer),
                        )}
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setViewLeadDetails(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function AbandonedBookingsPage() {
  return (
    <Suspense fallback={<PageLoader rows={5} />}>
      <AbandonedBookingsContent />
    </Suspense>
  );
}
