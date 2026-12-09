"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useRealtime } from "@/hooks/useRealtime";
import {
  Calendar,
  Clock,
  Loader2,
  Eye,
  MessageSquare,
  Star,
  ChevronLeft,
  ChevronRight,
  CalendarPlus,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import {
  StatusBadge,
  type StatusTone,
} from "@/components/dashboard/status-badge";
import { toast } from "sonner";
import { formatDate, formatTimeRange } from "@/lib/format";
import { getGoogleCalendarUrl } from "@/lib/calendar";

function SeekerBookingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const tabFilter = (searchParams.get("tab") || "all") as
    | "all"
    | "active"
    | "past";
  const page = Number(searchParams.get("page") || "1");

  const [bookings, setBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalPages, setTotalPages] = useState(1);
  const [firstLoad, setFirstLoad] = useState(true);
  const [sortedQuestions, setSortedQuestions] = useState<any[]>([]);

  const [viewResponsesBooking, setViewResponsesBooking] = useState<any | null>(
    null,
  );
  const [allQuestions, setAllQuestions] = useState<Record<string, string>>({});
  const [cancelBooking, setCancelBooking] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [feedbackBooking, setFeedbackBooking] = useState<any | null>(null);
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackText, setFeedbackText] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    if (!viewResponsesBooking) {
      setSortedQuestions([]);
      return;
    }
    const fetchSortedQuestions = async () => {
      try {
        const subId =
          viewResponsesBooking.subCategoryId ||
          viewResponsesBooking.subCategory?.id;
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
  }, [viewResponsesBooking]);

  const handleTabChange = (newTab: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", newTab);
    params.set("page", "1");
    router.push(`${pathname}?${params.toString()}`);
  };

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("page", String(newPage));
    router.push(`${pathname}?${params.toString()}`);
  };

  const fetchBookings = useCallback(
    async (isSilent = false) => {
      if (!isSilent) {
        setLoading(true);
      }
      try {
        const groupParam =
          tabFilter !== "all" ? `&statusGroup=${tabFilter}` : "";
        const res = await fetch(
          `/api/bookings?page=${page}&limit=5${groupParam}`,
        );
        if (!res.ok) throw new Error("Failed to load bookings");
        const json = await res.json();

        setBookings(json.data || []);
        setTotalPages(json.pagination?.totalPages || 1);
      } catch (err) {
        console.error(err);
        toast.error("Error loading your bookings.");
      } finally {
        setLoading(false);
        setFirstLoad(false);
      }
    },
    [page, tabFilter],
  );

  useEffect(() => {
    fetchBookings(firstLoad);
  }, [fetchBookings, firstLoad]);

  useEffect(() => {
    const fetchQuestions = async () => {
      try {
        const res = await fetch("/api/questions?limit=500");
        if (res.ok) {
          const json = await res.json();
          const qMap: Record<string, string> = {};
          (json.data || []).forEach((q: any) => {
            qMap[q.id] = q.fieldLabel;
          });
          setAllQuestions(qMap);
        }
      } catch (err) {
        console.error("Failed to load questions:", err);
      }
    };
    fetchQuestions();
  }, []);

  useRealtime(["bookings", "feedbacks"], () => fetchBookings(true));

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelBooking) return;
    if (!cancelReason.trim()) {
      toast.error("Please supply a reason for your cancellation request.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/bookings/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: cancelBooking.id,
          reason: cancelReason,
        }),
      });

      const json = await res.json();
      if (!res.ok)
        throw new Error(json.error || "Failed to submit cancellation request");

      toast.success("Cancellation request submitted successfully.");
      setCancelBooking(null);
      setCancelReason("");
      fetchBookings(true);
    } catch (err: any) {
      toast.error(err.message || "Something went wrong.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackBooking) return;
    if (!feedbackText.trim()) {
      toast.error("Please enter a short review.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch("/api/feedback/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookingId: feedbackBooking.id,
          rating: feedbackRating,
          rawFeedback: feedbackText,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to submit feedback.");

      toast.success("Thank you for sharing your feedback!");
      setFeedbackBooking(null);
      setFeedbackText("");
      setFeedbackRating(5);
      fetchBookings(true);
    } catch (err: any) {
      toast.error(err.message || "Feedback submission failed.");
    } finally {
      setActionLoading(false);
    }
  };

  const renderAnswer = (ans: unknown) => {
    let displayAns = "";
    let customVal = "";
    if (ans !== undefined) {
      if (ans && typeof ans === "object" && !Array.isArray(ans)) {
        const obj = ans as any;
        displayAns = Array.isArray(obj.selected)
          ? obj.selected.join(", ")
          : String(obj.selected || "");
        customVal = obj.customValue || "";
      } else if (Array.isArray(ans)) {
        displayAns = ans.join(", ");
      } else {
        displayAns = String(ans || "");
      }
    }
    return (
      <div className="rounded-lg border bg-muted/40 p-2.5 text-sm text-foreground">
        {displayAns || (
          <span className="italic text-muted-foreground">No response</span>
        )}
        {customVal && (
          <div className="mt-1.5 border-t border-dashed pt-1.5">
            <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-[#b86a16]">
              Custom Value
            </span>
            <span className="text-[#1c1f4a]">{customVal}</span>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="My Booked Sessions"
        description="Browse your active and past sessions. Inspect questionnaire answers, request cancellations, or submit feedback for completed sessions."
      />

      <Tabs value={tabFilter} onValueChange={handleTabChange}>
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="all" className="flex-1 sm:flex-none">
            All Bookings
          </TabsTrigger>
          <TabsTrigger value="active" className="flex-1 sm:flex-none">
            Active
          </TabsTrigger>
          <TabsTrigger value="past" className="flex-1 sm:flex-none">
            Past
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {loading ? (
        <PageLoader rows={3} />
      ) : bookings.length === 0 ? (
        <Card>
          <EmptyState
            icon={Calendar}
            title="No sessions found"
            description="Nothing matches this filter. Explore our offerings to register for a time slot."
            action={
              <Button
                onClick={() => router.push("/offerings")}
                className="bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
              >
                Browse Offerings
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {bookings.map((booking) => {
            const hasFeedback =
              booking.feedback !== null && booking.feedback !== undefined;
            const statusTheme: { tone: StatusTone; label: string } =
              booking.status === "confirmed"
                ? { tone: "success", label: "Confirmed" }
                : booking.status === "pending"
                  ? { tone: "warning", label: "Pending Review" }
                  : booking.status === "cancellation_pending"
                    ? {
                        tone: "danger",
                        label: "Cancellation Request Pending",
                      }
                    : booking.status === "cancelled"
                      ? { tone: "neutral", label: "Cancelled" }
                      : { tone: "info", label: "Completed" };

            return (
              <Card key={booking.id} className="gap-0 py-0">
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="break-words font-display text-base font-bold leading-snug text-[#1c1f4a]">
                          {booking.subCategory.name}
                        </h3>
                        <StatusBadge
                          tone={statusTheme.tone}
                          className="h-auto whitespace-normal text-left"
                        >
                          {statusTheme.label}
                        </StatusBadge>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {booking.slot ? (
                          <>
                            <span className="flex items-center gap-1 font-medium text-foreground">
                              <Calendar className="size-3.5 text-[#b86a16]" />
                              {formatDate(booking.slot.slotDate)}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="size-3.5 text-[#b86a16]" />
                              {formatTimeRange(
                                booking.slot.startTime,
                                booking.slot.endTime,
                              )}
                            </span>
                          </>
                        ) : (
                          <span className="italic">
                            Direct submission &ndash; date to be coordinated
                          </span>
                        )}
                        <span className="capitalize">
                          {booking.selectedFormat || "To be scheduled"}
                        </span>
                        {booking.paymentReceiptUrl && (
                          <a
                            href={booking.paymentReceiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#b86a16] hover:underline"
                          >
                            View receipt
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 md:shrink-0 md:justify-end">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setViewResponsesBooking(booking)}
                      >
                        <Eye /> Responses
                      </Button>

                      {(booking.status === "pending" ||
                        booking.status === "confirmed") && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setCancelBooking(booking)}
                          className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          Request cancel
                        </Button>
                      )}

                      {booking.status === "completed" && !hasFeedback && (
                        <Button
                          size="sm"
                          onClick={() => setFeedbackBooking(booking)}
                          className="bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
                        >
                          <MessageSquare /> Submit review
                        </Button>
                      )}
                      {booking.status === "confirmed" && booking.slot && (
                        <Button
                          asChild
                          variant="outline"
                          size="sm"
                          className="border-[#b86a16]/30 text-[#b86a16] hover:bg-[#b86a16]/5 hover:text-[#b86a16]"
                        >
                          <a
                            href={getGoogleCalendarUrl(booking, false)}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <CalendarPlus /> Add to calendar
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>

                  {booking.adminCancellationReason && (
                    <div className="rounded-md border border-red-100 bg-red-50/50 px-3 py-2 text-xs">
                      <span className="font-semibold text-red-700">Cancellation reason: </span>
                      <span className="break-words text-red-600">
                        {booking.adminCancellationReason}
                      </span>
                    </div>
                  )}

                  {booking.userCancellationReason &&
                    booking.status === "cancellation_pending" && (
                      <div className="rounded-md border bg-muted/40 px-3 py-2 text-xs">
                        <span className="font-semibold text-[#1c1f4a]">Your cancellation reason: </span>
                        <span className="break-words text-muted-foreground">
                          {booking.userCancellationReason}
                        </span>
                      </div>
                    )}

                  {booking.status === "completed" && hasFeedback && (
                    <div className="space-y-1.5 rounded-md border bg-muted/20 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b86a16]">
                          Your feedback
                        </div>
                        <div className="flex gap-0.5 text-[#b86a16]">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`size-3.5 ${
                                i < (booking.feedback?.rating || 0)
                                  ? "fill-[#b86a16]"
                                  : "opacity-30"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="break-words text-xs italic leading-relaxed text-muted-foreground">
                        &ldquo;{booking.feedback?.rawFeedback}&rdquo;
                      </p>
                      {booking.feedback?.enhancedFeedback && (
                        <div className="space-y-1 border-t border-dashed pt-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                            Featured on the landing page for improved readability
                          </span>
                          <p className="break-words text-xs italic leading-relaxed text-foreground">
                            &ldquo;{booking.feedback.enhancedFeedback}&rdquo;
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-4 pt-2">
              <Button
                variant="outline"
                size="icon"
                aria-label="Previous page"
                disabled={page === 1}
                onClick={() => handlePageChange(page - 1)}
              >
                <ChevronLeft />
              </Button>
              <span className="text-sm font-medium text-muted-foreground">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="icon"
                aria-label="Next page"
                disabled={page === totalPages}
                onClick={() => handlePageChange(page + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}

      <Dialog
        open={viewResponsesBooking !== null}
        onOpenChange={(open) => !open && setViewResponsesBooking(null)}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Submitted Questionnaire Responses</DialogTitle>
            <DialogDescription>
              The answers you provided when booking this session.
            </DialogDescription>
          </DialogHeader>

          {viewResponsesBooking && (
            <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-1">
              {Object.keys(viewResponsesBooking.formResponses || {}).length ===
              0 ? (
                <p className="py-4 text-center text-sm italic text-muted-foreground">
                  No questionnaire responses recorded.
                </p>
              ) : sortedQuestions.length > 0 ? (
                sortedQuestions.map((q) => (
                  <div key={q.id} className="space-y-1">
                    <Label className="block text-sm font-semibold text-[#1c1f4a]">
                      {q.fieldLabel}
                    </Label>
                    {renderAnswer(viewResponsesBooking.formResponses[q.id])}
                  </div>
                ))
              ) : (
                Object.entries(viewResponsesBooking.formResponses).map(
                  ([qId, ans]) => (
                    <div key={qId} className="space-y-1">
                      <Label className="block text-sm font-semibold text-[#1c1f4a]">
                        {allQuestions[qId] ||
                          `Question (${qId.substring(0, 8)})`}
                      </Label>
                      {renderAnswer(ans)}
                    </div>
                  ),
                )
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={cancelBooking !== null}
        onOpenChange={(open) => !open && setCancelBooking(null)}
      >
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Confirm Cancellation Request</DialogTitle>
            <DialogDescription>
              Are you sure you want to request cancellation for this timing
              slot? The team will review and confirm your cancellation details.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCancelSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cancel-reason">
                Reason for Cancellation <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="cancel-reason"
                required
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Please state why you need to reschedule or cancel..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelBooking(null)}
              >
                Go Back
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="bg-red-600 text-white hover:bg-red-700"
              >
                {actionLoading && <Loader2 className="animate-spin" />}
                Submit Request
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={feedbackBooking !== null}
        onOpenChange={(open) => !open && setFeedbackBooking(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader>
            <DialogTitle>Submit Session Feedback</DialogTitle>
            <DialogDescription>
              We would love to know about your session experience. Please rate
              and review your session with Sharath Kancherla.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFeedbackSubmit} className="space-y-4">
            <div className="space-y-1.5 rounded-lg border bg-muted/40 py-3 text-center">
              <Label className="block justify-center">Your Rating</Label>
              <div className="flex justify-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => {
                  const active = feedbackRating >= star;
                  return (
                    <button
                      key={star}
                      type="button"
                      aria-label={`${star} star${star > 1 ? "s" : ""}`}
                      onClick={() => setFeedbackRating(star)}
                      className="cursor-pointer p-1 transition-transform hover:scale-110"
                    >
                      <Star
                        className={`size-7 ${active ? "fill-[#b86a16] text-[#b86a16]" : "text-gray-300"}`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="feedback-text">
                Feedback Comments <span className="text-red-500">*</span>
              </Label>
              <Textarea
                id="feedback-text"
                required
                rows={4}
                value={feedbackText}
                onChange={(e) => setFeedbackText(e.target.value)}
                placeholder="Share details of your experience, learning, or overall review..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFeedbackBooking(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={actionLoading}
                className="bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
              >
                {actionLoading && <Loader2 className="animate-spin" />}
                Submit Feedback
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function SeekerBookingsPage() {
  return (
    <Suspense fallback={<PageLoader rows={3} />}>
      <SeekerBookingsContent />
    </Suspense>
  );
}
