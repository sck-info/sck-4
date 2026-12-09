"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import {
  TrendingUp,
  Images,
  Camera,
  MessageSquare,
  Users,
  Calendar,
  AlertTriangle,
  Star,
  CheckCircle,
  FileText,
  MapPin,
  HelpCircle,
  Layers,
  BookOpen,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatCard } from "@/components/dashboard/stat-card";
import { toast } from "sonner";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

type BookingStatusRow = {
  status: string;
  count: number;
};

type BookingFormatRow = {
  format: string;
  count: number;
};

type SlotStatusRow = {
  status: string;
  count: number;
};

type BookingsBySubCategoryRow = {
  name: string;
  Bookings: number;
};

type StatsData = {
  totalAboutSlides: number;
  totalMetrics: number;
  totalGallery: number;
  totalQueries: number;
  pendingQueries: number;
  totalUsers: number;
  totalBookings: number;
  totalDrafts: number;
  totalSlots: number;
  upcomingAvailableSlots: number;
  upcomingTotalSlots: number;
  totalCategories: number;
  totalOfferings: number;
  totalLocations: number;
  totalQuestions: number;
  bookingsByStatus: BookingStatusRow[];
  bookingsByFormat: BookingFormatRow[];
  slotsByStatus: SlotStatusRow[];
  averageRating: number;
  bookingsBySubCategory: BookingsBySubCategoryRow[];
};

export default function AdminDashboard() {
  const [stats, setStats] = useState<StatsData>({
    totalAboutSlides: 0,
    totalMetrics: 0,
    totalGallery: 0,
    totalQueries: 0,
    pendingQueries: 0,
    totalUsers: 0,
    totalBookings: 0,
    totalDrafts: 0,
    totalSlots: 0,
    upcomingAvailableSlots: 0,
    upcomingTotalSlots: 0,
    totalCategories: 0,
    totalOfferings: 0,
    totalLocations: 0,
    totalQuestions: 0,
    bookingsByStatus: [],
    bookingsByFormat: [],
    slotsByStatus: [],
    averageRating: 0,
    bookingsBySubCategory: [],
  });
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/stats");
      if (!res.ok) throw new Error("Failed to load dashboard metrics.");
      const json = await res.json();
      if (json.data) {
        setStats(json.data);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to load dashboard statistics.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Real-time synchronization
  useRealtime(
    [
      "users",
      "user_queries",
      "gallery",
      "about_slides",
      "metrics",
      "bookings",
      "booking_drafts",
      "offering_slots",
      "feedbacks",
    ],
    fetchStats,
  );

  if (!mounted) return null;

  if (loading) {
    return <PageLoader rows={4} />;
  }

  // Color mapping
  const STATUS_COLORS: Record<string, string> = {
    confirmed: "#6b8f71", // Sage green
    pending: "#b86a16", // Brand amber
    completed: "#1c1f4a", // Navy
    cancelled: "#c4796a", // Terracotta
    cancellation_pending: "#7a5e9a", // Purple
  };

  const FORMAT_COLORS: Record<string, string> = {
    online: "#4a6fa5", // Slate blue
    offline: "#b86a16", // Brand amber
  };

  // 1. KPI cards mapping (All titles uppercase!)
  const kpis = [
    {
      title: "TOTAL BOOKINGS",
      value: stats.totalBookings,
      description: "Successful registration checkouts",
      icon: Calendar,
      tone: "gold" as const,
    },
    {
      title: "ACTIVE USERS",
      value: stats.totalUsers,
      description: "Registered seeker accounts",
      icon: Users,
      tone: "sage" as const,
    },
    {
      title: "INTERESTED PENDING LEADS",
      value: stats.totalDrafts,
      description: "Dropped out before payment",
      icon: AlertTriangle,
      tone: "rose" as const,
    },
    {
      title: "FEEDBACK SCORE",
      value: `${stats.averageRating} / 5`,
      description: "Average customer rating score",
      icon: Star,
      tone: "gold" as const,
    },
    {
      title: "PENDING QUERIES",
      value: stats.pendingQueries,
      description: "Awaiting WhatsApp gateway replies",
      icon: MessageSquare,
      tone: "indigo" as const,
    },
    {
      title: "AVAILABLE / ANNOUNCED SLOTS",
      value: `${stats.upcomingAvailableSlots ?? 0} / ${stats.totalSlots ?? 0}`,
      description: "Upcoming available vs total announced slots",
      icon: CheckCircle,
      tone: "slate" as const,
    },
  ];

  // Pie chart data
  const pieData = (stats.bookingsByStatus || []).map((item) => ({
    name: (item.status || "unknown").replace(/_/g, " ").toUpperCase(),
    value: item.count,
    color: (item.status && STATUS_COLORS[item.status]) || "#9396ae",
  }));

  // Bar chart data (Online vs Offline format preference only)
  const barData = (stats.bookingsByFormat || [])
    .filter(
      (item) =>
        item.format &&
        (item.format.toLowerCase() === "online" ||
          item.format.toLowerCase() === "offline"),
    )
    .map((item) => ({
      name: item.format.toUpperCase(),
      Bookings: item.count,
      color: FORMAT_COLORS[item.format.toLowerCase()] || "#b86a16",
    }));

  // Slots utilization
  const totalSlotsCount = stats.totalSlots;
  const bookedSlots =
    stats.slotsByStatus.find((s) => s.status === "booked")?.count || 0;
  const availableSlots =
    stats.slotsByStatus.find((s) => s.status === "available")?.count || 0;
  const utilizationRate =
    totalSlotsCount > 0 ? Math.round((bookedSlots / totalSlotsCount) * 100) : 0;

  // Static Assets mapping
  const staticAssets = [
    {
      label: "SLIDESHOW ASSETS",
      value: stats.totalAboutSlides,
      subLabel: "Active Carousel Slides",
      icon: Images,
      tone: "rose" as const,
    },
    {
      label: "GALLERY COLLECTION",
      value: stats.totalGallery,
      subLabel: "Uploaded Photos",
      icon: Camera,
      tone: "slate" as const,
    },
    {
      label: "IMPACT METRICS",
      value: stats.totalMetrics,
      subLabel: "Configured Statistics",
      icon: TrendingUp,
      tone: "sage" as const,
    },
    {
      label: "OFFERING CATEGORIES",
      value: stats.totalCategories,
      subLabel: "Configured Folders",
      icon: Layers,
      tone: "gold" as const,
    },
    {
      label: "PROGRAM OFFERINGS",
      value: stats.totalOfferings,
      subLabel: "Active Sessions",
      icon: BookOpen,
      tone: "indigo" as const,
    },
    {
      label: "LOCATIONS",
      value: stats.totalLocations,
      subLabel: "Offline Locations & virtual sites",
      icon: MapPin,
      tone: "slate" as const,
    },
    {
      label: "SCREENING QUESTIONS",
      value: stats.totalQuestions,
      subLabel: "Active form prompts",
      icon: HelpCircle,
      tone: "rose" as const,
    },
  ];

  return (
    <div className="w-full space-y-6">
      <PageHeader
        title="Administrator Dashboard"
        description="Real-time business performance analytics, booking flows, and website engagement indicators."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => (
          <StatCard
            key={kpi.title}
            label={kpi.title}
            value={kpi.value}
            hint={kpi.description}
            icon={kpi.icon}
            tone={kpi.tone}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="shadow-xs">
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-semibold text-[#1c1f4a]">
              Booking Status Distribution
            </CardTitle>
            <CardDescription>
              Proportion of registrations by status code
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {pieData.length === 0 ? (
              <EmptyState
                title="No booking metrics yet"
                description="No booking metrics available to analyze yet."
                className="h-full py-6"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="45%"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <ChartTooltip
                    contentStyle={{
                      background: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      fontSize: "11px",
                      fontFamily: "sans-serif",
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconSize={8}
                    iconType="circle"
                    formatter={(value) => (
                      <span className="text-[10px] font-semibold uppercase text-[#1c1f4a]">
                        {value}
                      </span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-xs">
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-semibold text-[#1c1f4a]">
              Service Format Preference
            </CardTitle>
            <CardDescription>
              Online video consults vs walk-in bookings
            </CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {barData.length === 0 ? (
              <EmptyState
                title="No format metrics yet"
                description="No delivery format metrics recorded."
                className="h-full py-6"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barData}
                  margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                >
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "#1c1f4a", fontWeight: "bold" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: "#5a5e7a" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <ChartTooltip
                    cursor={{ fill: "rgba(28, 31, 74, 0.03)" }}
                    contentStyle={{
                      background: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Bar dataKey="Bookings" radius={[8, 8, 0, 0]}>
                    {barData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="shadow-xs">
          <CardHeader>
            <CardTitle className="text-sm font-semibold text-[#1c1f4a]">
              Time Slot Utilization
            </CardTitle>
            <CardDescription>Ratio of booked vs total active slots</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative flex items-center justify-center py-2">
              <svg className="h-32 w-32 -rotate-90 transform">
                <circle
                  cx="64"
                  cy="64"
                  r="50"
                  stroke="#f3f4f6"
                  strokeWidth="10"
                  fill="transparent"
                />
                <circle
                  cx="64"
                  cy="64"
                  r="50"
                  stroke="#b86a16"
                  strokeWidth="10"
                  fill="transparent"
                  strokeDasharray={314}
                  strokeDashoffset={314 - (314 * utilizationRate) / 100}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>
              <div className="absolute text-center">
                <span className="text-2xl font-semibold text-[#1c1f4a]">
                  {utilizationRate}%
                </span>
                <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  Booked Rate
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t pt-4 text-sm text-muted-foreground">
              <div className="flex justify-between">
                <span>Booked slots</span>
                <span className="font-mono text-[#1c1f4a]">{bookedSlots}</span>
              </div>
              <div className="flex justify-between">
                <span>Available slots</span>
                <span className="font-mono text-[#1c1f4a]">{availableSlots}</span>
              </div>
              <div className="flex justify-between">
                <span>Total configured</span>
                <span className="font-mono text-[#1c1f4a]">{totalSlotsCount}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden shadow-xs md:col-span-2">
          <CardHeader className="border-b">
            <CardTitle className="text-sm font-semibold text-[#1c1f4a]">
              Sub-category Booking Breakdown
            </CardTitle>
            <CardDescription>
              Distribution of seeker registrations across offering programs
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            {stats.bookingsBySubCategory.length === 0 ? (
              <EmptyState
                title="No registrations yet"
                description="No offering registrations recorded yet."
                className="h-full py-6"
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stats.bookingsBySubCategory}
                  layout="vertical"
                  margin={{ top: 10, right: 30, left: 10, bottom: 5 }}
                >
                  <XAxis
                    type="number"
                    tick={{ fontSize: 9, fill: "#5a5e7a" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    dataKey="name"
                    type="category"
                    tick={{ fontSize: 8, fill: "#1c1f4a", fontWeight: "bold" }}
                    axisLine={false}
                    tickLine={false}
                    width={100}
                  />
                  <ChartTooltip
                    cursor={{ fill: "rgba(184, 106, 22, 0.04)" }}
                    contentStyle={{
                      background: "white",
                      border: "1px solid #e5e7eb",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                  />
                  <Bar
                    dataKey="Bookings"
                    fill="#b86a16"
                    radius={[0, 6, 6, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-xs">
        <CardHeader className="border-b">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-[#1c1f4a]">
            <FileText className="size-4 text-[#b86a16]" />
            Website Static Assets Overview
          </CardTitle>
          <CardDescription>
            Summary of active content, structures, payment gateways, and
            screening forms configured on the website.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {staticAssets.map((asset) => (
              <StatCard
                key={asset.label}
                label={asset.label}
                value={asset.value}
                hint={asset.subLabel}
                icon={asset.icon}
                tone={asset.tone}
                className="shadow-none"
              />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
