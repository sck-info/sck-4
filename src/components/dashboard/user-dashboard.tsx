"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useRealtime } from "@/hooks/useRealtime";
import { motion } from "framer-motion";
import {
  Calendar,
  Clock,
  MapPin,
  Loader2,
  ClipboardList,
  Activity,
  CheckCircle,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatCard } from "@/components/dashboard/stat-card";
import { toast } from "sonner";
import { formatDate, formatTimeRange } from "@/lib/format";

type Booking = {
  id: string;
  status:
    | "pending"
    | "confirmed"
    | "cancellation_pending"
    | "cancelled"
    | "completed";
  selectedFormat: string | null;
  paymentReceiptUrl: string | null;
  createdAt: string;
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
};

export default function UserDashboard() {
  const { data: session, status } = useSession();
  const router = useRouter();

  // Bookings state
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch bookings
  const fetchBookings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/bookings?page=1&limit=100`);
      if (!res.ok) throw new Error("Failed to load bookings");
      const json = await res.json();
      setBookings(json.data || []);
    } catch (err) {
      console.error(err);
      toast.error("Error loading dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (status === "authenticated") {
      fetchBookings();
    }
  }, [status, fetchBookings]);

  // Real-time synchronization
  useRealtime(["bookings"], fetchBookings);

  // Calculate statistics
  const totalCount = bookings.length;
  const activeCount = bookings.filter(
    (b) =>
      b.status === "pending" ||
      b.status === "confirmed" ||
      b.status === "cancellation_pending",
  ).length;
  const completedCount = bookings.filter(
    (b) => b.status === "completed",
  ).length;
  const cancelledCount = bookings.filter(
    (b) => b.status === "cancelled",
  ).length;

  const upcomingConfirmed = bookings.filter((b) => b.status === "confirmed");

  if (status === "loading") {
    return <PageLoader rows={3} />;
  }

  const stats = [
    { label: "Total booked", value: totalCount, icon: ClipboardList, tone: "indigo" as const },
    { label: "Active slots", value: activeCount, icon: Activity, tone: "gold" as const },
    { label: "Completed", value: completedCount, icon: CheckCircle, tone: "sage" as const },
    { label: "Cancelled", value: cancelledCount, icon: AlertTriangle, tone: "rose" as const },
  ];

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title={`Hi, ${session?.user?.name || "Seeker"}`}
        description="Welcome to your seeker dashboard. Here you can track your registered sessions, inspect booking statuses, and access confirmed meeting locations."
      />

      <div className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <StatCard
            key={s.label}
            label={s.label}
            value={s.value}
            icon={s.icon}
            tone={s.tone}
          />
        ))}
      </div>

      <Card className="shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b">
          <CardTitle className="font-display text-base font-semibold text-[#1c1f4a]">
            Upcoming confirmed sessions
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/dashboard/bookings")}
            className="shrink-0 text-xs font-semibold text-[#b86a16] hover:bg-[#fdf0dc] hover:text-[#b86a16]"
          >
            View all bookings &rarr;
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="mb-2 animate-spin text-[#b86a16]" size={24} />
              <p className="text-xs text-muted-foreground">
                Fetching recent sessions...
              </p>
            </div>
          ) : upcomingConfirmed.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No confirmed upcoming sessions scheduled."
              action={
                <Button
                  onClick={() => router.push("/offerings")}
                  className="bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
                >
                  Browse & Book Offerings
                </Button>
              }
            />
          ) : (
            <div className="divide-y">
              {upcomingConfirmed.slice(0, 5).map((booking) => (
                <motion.div
                  key={booking.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex flex-col justify-between gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <h3 className="text-sm font-semibold text-[#1c1f4a]">
                      {booking.subCategory.name}
                    </h3>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0 text-[#b86a16]" />
                      <span className="capitalize">
                        {booking.selectedFormat || "Direct Submission"} (
                        {booking.paymentReceiptUrl ? "Paid" : "Receipt Pending"})
                      </span>
                    </div>
                  </div>

                  {booking.slot && (
                    <div className="text-xs sm:text-right">
                      <div className="flex items-center gap-1.5 font-semibold text-[#1c1f4a] sm:justify-end">
                        <Calendar className="size-3.5 text-[#b86a16]" />{" "}
                        {formatDate(booking.slot.slotDate)}
                      </div>
                      <div className="mt-0.5 text-muted-foreground">
                        {formatTimeRange(booking.slot.startTime, booking.slot.endTime)}
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
