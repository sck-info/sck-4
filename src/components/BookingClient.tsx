"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useRealtime } from "@/hooks/useRealtime";
import {
  Calendar,
  Clock,
  MapPin,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { TimeSelect } from "@/components/ui/time-select";
import { format } from "date-fns";
import { formatDate, formatTimeRange } from "@/lib/format";
import { QRCodeSVG } from "qrcode.react";
import { buildUpiLink } from "@/lib/settings-shared";
import { isValidNumberValue, sanitizeNumberInput } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

type Question = {
  id: string;
  fieldLabel: string;
  fieldType: string;
  options: any; // array of strings
  allowOther: boolean;
  isRequired: boolean;
  sortOrder: number;
};

type SubCategory = {
  id: string;
  name: string;
  description: string | null;
  requiresBooking: boolean;
  categoryId: string;
  price: number | null;
};

type PaymentInfo = { upiId: string; payeeName: string };

type Slot = {
  id: string;
  slotDate: string;
  startTime: string;
  endTime: string;
  status: string;
  locations: { id: string; name: string; type: string; url: string }[];
};

export default function BookingClient({
  subCategory,
  payment,
  initialQuestions,
}: {
  subCategory: SubCategory;
  payment: PaymentInfo;
  initialQuestions: Question[];
}) {
  const { data: session, status } = useSession();
  const router = useRouter();

  // 1. Login Redirect Guard
  useEffect(() => {
    if (status === "unauthenticated") {
      const callbackUrl = encodeURIComponent(window.location.pathname);
      router.push(`/login?callbackUrl=${callbackUrl}`);
    }
  }, [status, router]);

  // States
  const [currentSubCategory, setCurrentSubCategory] =
    useState<SubCategory>(subCategory);
  const [currentPayment, setCurrentPayment] =
    useState<PaymentInfo>(payment);
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    setIsMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
  }, []);
  const price = currentSubCategory.price ?? 0;
  const needsPayment = price > 0;
  const upiLink =
    needsPayment && currentPayment.upiId
      ? buildUpiLink({
          upiId: currentPayment.upiId,
          payeeName: currentPayment.payeeName,
          amount: price,
          note: currentSubCategory.name,
        })
      : "";
  const [questions, setQuestions] = useState<Question[]>(initialQuestions);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(true);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<
    "online" | "offline" | null
  >(null);
  const [selectedLocationId, setSelectedLocationId] = useState<string>("");

  // Form states
  const [formResponses, setFormResponses] = useState<Record<string, any>>({});
  const [otherResponses, setOtherResponses] = useState<Record<string, string>>(
    {},
  );
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Calendar month/year navigation state
  const today = new Date();
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [currentYear, setCurrentYear] = useState(today.getFullYear());

  // Load available slots
  const loadSlots = async () => {
    try {
      const res = await fetch(
        `/api/offerings/slots?subCategoryId=${subCategory.id}`,
      );
      const json = await res.json();
      if (json.success) {
        setSlots(json.data);
      }
    } catch (err) {
      console.error("Failed to load slots:", err);
    } finally {
      setLoadingSlots(false);
    }
  };

  // Reload schema changes dynamically
  const reloadQuestions = async () => {
    try {
      const res = await fetch(
        `/api/sub-categories/${subCategory.id}/questions`,
      );
      const json = await res.json();
      if (json.success && json.data) {
        setQuestions(json.data);
      }
    } catch (err) {
      console.error("Failed to refresh questions:", err);
    }
  };

  // Reload sub-category state dynamically
  const reloadSubCategory = async () => {
    try {
      const res = await fetch(`/api/sub-categories/${subCategory.id}`);
      const json = await res.json();
      if (json.success && json.data) {
        const { subCategory: latestSub, payment: latestPayment } = json.data;
        setCurrentSubCategory(latestSub);
        setCurrentPayment(latestPayment);
        if (!latestSub.isActive) {
          router.push("/offerings");
        }
      }
    } catch (err) {
      console.error("Failed to reload sub-category:", err);
    }
  };

  useEffect(() => {
    loadSlots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Real-time slot validity check
  useEffect(() => {
    if (selectedSlot) {
      const freshSlot = slots.find((s) => s.id === selectedSlot.id);
      if (!freshSlot || freshSlot.status !== "available") {
        setSelectedSlot(null);
        setSelectedDate(null);
        setSelectedFormat(null);
        setSelectedLocationId("");
      } else {
        const timingChanged =
          freshSlot.slotDate !== selectedSlot.slotDate ||
          freshSlot.startTime !== selectedSlot.startTime ||
          freshSlot.endTime !== selectedSlot.endTime;

        const hasOnline = freshSlot.locations.some((l) => l.type === "online");
        const hasOffline = freshSlot.locations.some(
          (l) => l.type === "offline",
        );

        let formatNoLongerSupported = false;
        if (selectedFormat === "online" && !hasOnline)
          formatNoLongerSupported = true;
        if (selectedFormat === "offline" && !hasOffline)
          formatNoLongerSupported = true;

        let locationNoLongerSupported = false;
        if (selectedFormat === "offline" && selectedLocationId) {
          const locExists = freshSlot.locations.some(
            (l) => l.id === selectedLocationId,
          );
          if (!locExists) locationNoLongerSupported = true;
        }

        if (
          timingChanged ||
          formatNoLongerSupported ||
          locationNoLongerSupported
        ) {
          setSelectedSlot(null);
          setSelectedDate(null);
          setSelectedFormat(null);
          setSelectedLocationId("");
        } else {
          setSelectedSlot(freshSlot);
        }
      }
    }
  }, [slots, selectedSlot, selectedFormat, selectedLocationId]);

  // Real-time Update listeners
  useRealtime(["offering_slots"], loadSlots);
  useRealtime(["sub_category_questions", "form_questions"], reloadQuestions);
  useRealtime(["offering_sub_categories", "settings"], reloadSubCategory);

  // Debounced Autosave Effect for Abandoned Lead Recovery
  useEffect(() => {
    if (status !== "authenticated" || !session?.user?.id) return;

    const hasResponses = Object.keys(formResponses).length > 0;
    const hasSlot = !!selectedSlot;
    const hasFormat = !!selectedFormat;
    const hasLocation = !!selectedLocationId;

    if (!hasResponses && !hasSlot && !hasFormat && !hasLocation) return;

    const mappedResponses = { ...formResponses };
    for (const qId of Object.keys(mappedResponses)) {
      const val = mappedResponses[qId];
      if (
        otherResponses[qId] &&
        (val === "Other" || (Array.isArray(val) && val.includes("Other")))
      ) {
        mappedResponses[qId] = {
          selected: val,
          customValue: otherResponses[qId],
        };
      }
    }

    const delayDebounce = setTimeout(async () => {
      try {
        await fetch("/api/bookings/autosave", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            subCategoryId: subCategory.id,
            slotId: selectedSlot?.id || null,
            selectedFormat: selectedFormat || null,
            selectedLocationId: selectedLocationId || null,
            formResponses: mappedResponses,
          }),
        });
      } catch (err) {
        console.warn("Failed to autosave booking draft:", err);
      }
    }, 2000);

    return () => clearTimeout(delayDebounce);
  }, [
    formResponses,
    otherResponses,
    selectedSlot,
    selectedFormat,
    selectedLocationId,
    status,
    session?.user?.id,
    subCategory.id,
  ]);

  // Month navigation calculations
  const nextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((prev) => prev + 1);
    } else {
      setCurrentMonth((prev) => prev + 1);
    }
    setSelectedDate(null);
    setSelectedSlot(null);
  };

  const prevMonth = () => {
    const isCurrentMonth =
      currentMonth === today.getMonth() && currentYear === today.getFullYear();
    if (isCurrentMonth) return; // Disable backward navigation

    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((prev) => prev - 1);
    } else {
      setCurrentMonth((prev) => prev - 1);
    }
    setSelectedDate(null);
    setSelectedSlot(null);
  };

  // Calculate calendar grid days
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  // Helper: check if a date has slots available
  const getSlotsForDate = (dateStr: string) => {
    return slots.filter((slot) => slot.slotDate === dateStr);
  };

  const handleDayClick = (day: number) => {
    // Format: YYYY-MM-DD
    const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const dateSlots = getSlotsForDate(dateStr);
    if (dateSlots.length > 0) {
      setSelectedDate(dateStr);
      setSelectedSlot(null);
      setSelectedFormat(null);
      setSelectedLocationId("");
    }
  };

  const handleSlotClick = (slot: Slot) => {
    setSelectedSlot(slot);
    // Reset locations choice
    setSelectedFormat(null);
    setSelectedLocationId("");
    if (slot.locations.length > 0) {
      const firstLoc = slot.locations[0];
      setSelectedFormat(firstLoc.type as any);
      setSelectedLocationId(firstLoc.id);
    }
  };

  const handleInputChange = (questionId: string, val: any) => {
    setFormResponses((prev) => ({
      ...prev,
      [questionId]: val,
    }));
  };

  const handleOtherTextChange = (questionId: string, val: string) => {
    setOtherResponses((prev) => ({
      ...prev,
      [questionId]: val,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    // Validation
    if (currentSubCategory.requiresBooking && !selectedSlot) {
      setErrorMsg("Please select an available timing slot.");
      return;
    }

    // Question validation
    for (const q of questions) {
      const rawVal = formResponses[q.id];
      const isEmpty =
        rawVal === undefined ||
        rawVal === null ||
        rawVal === "" ||
        (typeof rawVal === "string" && rawVal.trim() === "") ||
        (Array.isArray(rawVal) && rawVal.length === 0);

      if (q.isRequired && isEmpty) {
        setErrorMsg(`Please answer the required question: "${q.fieldLabel}"`);
        return;
      }

      if (!isEmpty && q.fieldType === "number" && !isValidNumberValue(rawVal)) {
        setErrorMsg(`Please enter a valid number for: "${q.fieldLabel}"`);
        return;
      }
    }

    // Payment receipt validation
    if (needsPayment && !receiptFile) {
      setErrorMsg(
        "Please upload your transaction screenshot receipt to complete registration.",
      );
      return;
    }

    setSubmitting(true);

    try {
      // 1. Fetch latest subcategory status before submitting
      const checkRes = await fetch(`/api/sub-categories/${subCategory.id}`);
      const checkJson = await checkRes.json();
      if (checkJson.success && checkJson.data) {
        const { subCategory: latestSub } = checkJson.data;
        if (!latestSub.isActive) {
          setErrorMsg("This offering is no longer active.");
          router.push("/offerings");
          return;
        }
      }
      // Map response to handle "Other" custom option text values
      const mappedResponses = { ...formResponses };
      for (const qId of Object.keys(mappedResponses)) {
        const val = mappedResponses[qId];
        if (
          otherResponses[qId] &&
          (val === "Other" || (Array.isArray(val) && val.includes("Other")))
        ) {
          mappedResponses[qId] = {
            selected: val,
            customValue: otherResponses[qId],
          };
        }
      }

      // Build FormData payload to support file upload
      const formData = new FormData();
      formData.append("subCategoryId", subCategory.id);
      if (selectedSlot?.id) formData.append("slotId", selectedSlot.id);
      if (selectedFormat) formData.append("selectedFormat", selectedFormat);
      if (selectedLocationId)
        formData.append("selectedLocationId", selectedLocationId);
      formData.append("formResponses", JSON.stringify(mappedResponses));
      if (receiptFile) {
        formData.append("receiptFile", receiptFile);
      }

      const res = await fetch("/api/bookings/submit", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (res.ok && json.success) {
        router.push(`/bookings/thank-you?bookingId=${json.data.id}`);
      } else {
        setErrorMsg(json.error || "Failed to submit booking request.");
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("An unexpected error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading" || status === "unauthenticated") {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "50vh",
        }}
      >
        <Loader2
          className="animate-spin"
          size={40}
          style={{ color: "var(--indigo)" }}
        />
        <p
          style={{
            marginTop: 16,
            color: "var(--text-mid)",
            fontFamily: "'DM Sans', sans-serif",
          }}
        >
          Verifying your session...
        </p>
      </div>
    );
  }

  // Pre-fill defaults
  const userDetails = session?.user as any;

  return (
    <div
      style={{
        maxWidth: 900,
        margin: "0 auto",
        padding: "1.5rem 1.5rem 2rem",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      <Link
        href="/offerings"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 13,
          color: "var(--gold)",
          textDecoration: "none",
          fontWeight: 600,
          marginBottom: 20,
          transition: "opacity 0.2s",
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.opacity = "0.85";
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.opacity = "1";
        }}
      >
        <span>← Back to Offerings</span>
      </Link>
      <h2
        style={{
          fontFamily: "'Cormorant Garamond', serif",
          fontSize: "clamp(32px, 4vw, 48px)",
          color: "var(--indigo)",
          fontWeight: 400,
          lineHeight: 1.1,
          marginBottom: 10,
        }}
      >
        Book: {currentSubCategory.name}
      </h2>
      <p
        style={{
          color: "var(--text-mid)",
          fontWeight: 300,
          fontSize: 15,
          marginBottom: "2rem",
        }}
      >
        Please complete the reservation slots &amp; details below.
      </p>

      {!loadingSlots &&
      currentSubCategory.requiresBooking &&
      slots.length === 0 ? (
        <div
          style={{
            background: "white",
            padding: "3.5rem 2rem",
            borderRadius: 24,
            border: "1px solid rgba(28,31,74,0.06)",
            boxShadow: "0 4px 30px rgba(28,31,74,0.04)",
            textAlign: "center",
            maxWidth: 580,
            margin: "3rem auto",
          }}
        >
          <Calendar
            style={{
              width: 44,
              height: 44,
              color: "var(--gold)",
              margin: "0 auto 16px",
            }}
          />
          <h3
            style={{
              fontFamily: "'Cormorant Garamond', serif",
              fontSize: 28,
              color: "var(--indigo)",
              marginBottom: 8,
              fontWeight: 500,
            }}
          >
            No Available Slots
          </h3>
          <p
            style={{
              color: "var(--text-mid)",
              fontSize: 14,
              lineHeight: 1.65,
              margin: "0 0 24px",
            }}
          >
            There are no timings or slots currently announced for{" "}
            <strong>{currentSubCategory.name}</strong>. Please check back later
            or contact the administrator.
          </p>
          <Link
            href="/offerings"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              background: "var(--gold)",
              color: "white",
              padding: "10px 24px",
              borderRadius: 100,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: "none",
              boxShadow: "0 4px 14px rgba(232,150,46,0.15)",
              transition: "transform 0.2s",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.transform = "translateY(-1.5px)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            Explore Other Offerings
          </Link>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
            gap: 32,
            alignItems: "start",
          }}
        >
          {currentSubCategory.requiresBooking ? (
            <div
              style={{
                background: "white",
                padding: 24,
                borderRadius: 20,
                border: "1px solid rgba(28,31,74,0.06)",
                boxShadow: "0 4px 20px rgba(28,31,74,0.03)",
              }}
            >
              <h3
                style={{
                  fontFamily: "'Cormorant Garamond', serif",
                  fontSize: 24,
                  color: "var(--indigo)",
                  margin: "0 0 16px 0",
                  fontWeight: 500,
                }}
              >
                1. Select Date &amp; Timing
              </h3>

              <div
                style={{
                  background: "rgba(232,150,46,0.05)",
                  border: "1px solid rgba(232,150,46,0.18)",
                  borderRadius: 12,
                  padding: "10px 14px",
                  marginBottom: 16,
                  fontSize: 12,
                  color: "var(--indigo)",
                  lineHeight: 1.5,
                  fontWeight: 400,
                }}
              >
                <strong>Tip:</strong> Dates with available slots are highlighted
                in light gold. Please toggle months using the arrows if no slots
                are visible in the current month.
              </div>

              {loadingSlots ? (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    padding: "2rem",
                  }}
                >
                  <Loader2
                    className="animate-spin"
                    size={24}
                    style={{ color: "var(--gold)" }}
                  />
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 16,
                    }}
                  >
                    <button
                      onClick={prevMonth}
                      disabled={
                        currentMonth === today.getMonth() &&
                        currentYear === today.getFullYear()
                      }
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--indigo)",
                        cursor: "pointer",
                        opacity:
                          currentMonth === today.getMonth() &&
                          currentYear === today.getFullYear()
                            ? 0.3
                            : 1,
                      }}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <span
                      style={{
                        fontWeight: 600,
                        color: "var(--indigo)",
                        fontSize: 16,
                      }}
                    >
                      {monthNames[currentMonth]} {currentYear}
                    </span>
                    <button
                      onClick={nextMonth}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--indigo)",
                        cursor: "pointer",
                      }}
                    >
                      <ChevronRight size={20} />
                    </button>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(7, 1fr)",
                      textAlign: "center",
                      fontWeight: 600,
                      color: "var(--gold)",
                      fontSize: 12,
                      marginBottom: 8,
                    }}
                  >
                    <span>Su</span>
                    <span>Mo</span>
                    <span>Tu</span>
                    <span>We</span>
                    <span>Th</span>
                    <span>Fr</span>
                    <span>Sa</span>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(7, 1fr)",
                      gap: 6,
                    }}
                  >
                    {Array.from({ length: firstDayIndex }).map((_, i) => (
                      <div key={`empty-${i}`} />
                    ))}

                    {Array.from({ length: daysInMonth }).map((_, i) => {
                      const day = i + 1;
                      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const dateSlots = getSlotsForDate(dateStr);
                      const isAvailable = dateSlots.length > 0;
                      const isSelected = selectedDate === dateStr;

                      return (
                        <button
                          key={`day-${day}`}
                          onClick={() => handleDayClick(day)}
                          disabled={!isAvailable}
                          style={{
                            aspectRatio: "1/1",
                            borderRadius: "50%",
                            border: isSelected
                              ? "2px solid var(--gold)"
                              : "none",
                            background: isSelected
                              ? "rgba(232,150,46,0.12)"
                              : isAvailable
                                ? "rgba(232,150,46,0.05)"
                                : "transparent",
                            color: isAvailable ? "var(--indigo)" : "#bbb",
                            fontWeight: isAvailable ? 600 : 300,
                            cursor: isAvailable ? "pointer" : "default",
                            transition: "all 0.2s",
                            fontSize: 13,
                          }}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>

                  {selectedDate && (
                    <div
                      style={{
                        marginTop: 24,
                        borderTop: "1px solid rgba(28,31,74,0.06)",
                        paddingTop: 16,
                      }}
                    >
                      <h4
                        style={{
                          fontSize: 14,
                          color: "var(--indigo)",
                          fontWeight: 600,
                          marginBottom: 12,
                        }}
                      >
                        Available Timings on {formatDate(selectedDate)}:
                      </h4>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                        }}
                      >
                        {getSlotsForDate(selectedDate).map((slot) => {
                          const isSlotSelected = selectedSlot?.id === slot.id;
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => handleSlotClick(slot)}
                              style={{
                                padding: "12px 16px",
                                borderRadius: 10,
                                border: isSlotSelected
                                  ? "2px solid var(--gold)"
                                  : "1px solid rgba(28,31,74,0.1)",
                                background: isSlotSelected
                                  ? "rgba(232,150,46,0.05)"
                                  : "transparent",
                                textAlign: "left",
                                cursor: "pointer",
                                transition: "all 0.2s",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              <span
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: 8,
                                  fontSize: 13,
                                  fontWeight: 500,
                                  color: "var(--indigo)",
                                }}
                              >
                                <Clock
                                  size={16}
                                  style={{ color: "var(--gold)" }}
                                />
                                {formatTimeRange(slot.startTime, slot.endTime)}
                              </span>
                              {isSlotSelected && (
                                <Check
                                  size={16}
                                  style={{ color: "var(--gold)" }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div
              style={{
                background: "white",
                padding: 24,
                borderRadius: 20,
                border: "1px solid rgba(28,31,74,0.06)",
                boxShadow: "0 4px 20px rgba(28,31,74,0.03)",
              }}
            >
              <h3
                style={{
                  fontFamily: "'Cormorant Garamond', serif",
                  fontSize: 24,
                  color: "var(--indigo)",
                  margin: "0 0 16px 0",
                  fontWeight: 500,
                }}
              >
                Direct Submission
              </h3>
              <p
                style={{
                  color: "var(--text-mid)",
                  fontSize: 14,
                  lineHeight: 1.6,
                  margin: 0,
                }}
              >
                This session does not require booking scheduled slots. Please
                complete the registration form below, and we will contact you
                directly to confirm.
              </p>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            style={{
              background: "white",
              padding: 28,
              borderRadius: 20,
              border: "1px solid rgba(28,31,74,0.06)",
              boxShadow: "0 4px 20px rgba(28,31,74,0.03)",
            }}
          >
            <h3
              style={{
                fontFamily: "'Cormorant Garamond', serif",
                fontSize: 24,
                color: "var(--indigo)",
                margin: "0 0 20px 0",
                fontWeight: 500,
              }}
            >
              {currentSubCategory.requiresBooking
                ? "2. Complete Questionnaire"
                : "1. Complete Questionnaire"}
            </h3>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                marginBottom: 24,
                borderBottom: "1px solid rgba(28,31,74,0.06)",
                paddingBottom: 20,
              }}
            >
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-mid)",
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                  }}
                >
                  Name
                </label>
                <div
                  style={{
                    padding: "10px 12px",
                    border: "1px solid rgba(28,31,74,0.08)",
                    background: "#fafafa",
                    borderRadius: 8,
                    color: "var(--text-mid)",
                    fontSize: 14,
                    marginTop: 4,
                  }}
                >
                  {userDetails?.name}
                </div>
              </div>
              <div>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-mid)",
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                  }}
                >
                  Email
                </label>
                <div
                  style={{
                    padding: "10px 12px",
                    border: "1px solid rgba(28,31,74,0.08)",
                    background: "#fafafa",
                    borderRadius: 8,
                    color: "var(--text-mid)",
                    fontSize: 14,
                    marginTop: 4,
                  }}
                >
                  {userDetails?.email}
                </div>
              </div>
              {userDetails?.phone && (
                <div>
                  <label
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      color: "var(--text-mid)",
                      textTransform: "uppercase",
                      letterSpacing: 0.5,
                    }}
                  >
                    Phone Number
                  </label>
                  <div
                    style={{
                      padding: "10px 12px",
                      border: "1px solid rgba(28,31,74,0.08)",
                      background: "#fafafa",
                      borderRadius: 8,
                      color: "var(--text-mid)",
                      fontSize: 14,
                      marginTop: 4,
                    }}
                  >
                    {userDetails.phoneCode} {userDetails.phone}
                  </div>
                </div>
              )}
            </div>

            {selectedSlot && selectedSlot.locations.length > 0 && (
              <div style={{ marginBottom: 24 }}>
                <label
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: "var(--text-mid)",
                    textTransform: "uppercase",
                    letterSpacing: 0.5,
                  }}
                >
                  Select Format Type
                </label>
                <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                  {selectedSlot.locations.map((loc) => {
                    const isLocSelected = selectedLocationId === loc.id;
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          setSelectedLocationId(loc.id);
                          setSelectedFormat(loc.type as any);
                        }}
                        style={{
                          flex: 1,
                          padding: "12px",
                          borderRadius: 10,
                          border: isLocSelected
                            ? "2px solid var(--gold)"
                            : "1px solid rgba(28,31,74,0.1)",
                          background: isLocSelected
                            ? "rgba(232,150,46,0.05)"
                            : "transparent",
                          cursor: "pointer",
                          fontWeight: 600,
                          fontSize: 13,
                          color: "var(--indigo)",
                          textTransform: "capitalize",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 8,
                        }}
                      >
                        {loc.type === "online" ? (
                          <Clock size={16} />
                        ) : (
                          <MapPin size={16} />
                        )}
                        {loc.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
              {questions.map((q) => {
                const opts = Array.isArray(q.options)
                  ? (q.options as string[])
                  : [];
                const val = formResponses[q.id] || "";

                return (
                  <div key={q.id}>
                    <label
                      style={{
                        fontSize: 13,
                        fontWeight: 600,
                        color: "var(--indigo)",
                        display: "block",
                        marginBottom: 6,
                      }}
                    >
                      {q.fieldLabel}{" "}
                      {q.isRequired && (
                        <span style={{ color: "var(--gold)" }}>*</span>
                      )}
                    </label>

                    {q.fieldType === "short_answer" && (
                      <input
                        type="text"
                        required={q.isRequired}
                        placeholder={`Enter ${q.fieldLabel.toLowerCase()}...`}
                        value={val}
                        onChange={(e) =>
                          handleInputChange(q.id, e.target.value)
                        }
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          border: "1px solid rgba(28,31,74,0.15)",
                          borderRadius: 8,
                          outline: "none",
                          fontSize: 14,
                        }}
                      />
                    )}

                    {q.fieldType === "long_answer" && (
                      <textarea
                        required={q.isRequired}
                        rows={4}
                        placeholder={`Provide details for ${q.fieldLabel.toLowerCase()}...`}
                        value={val}
                        onChange={(e) =>
                          handleInputChange(q.id, e.target.value)
                        }
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          border: "1px solid rgba(28,31,74,0.15)",
                          borderRadius: 8,
                          outline: "none",
                          fontSize: 14,
                          resize: "vertical",
                        }}
                      />
                    )}

                    {q.fieldType === "number" && (
                      <input
                        type="text"
                        inputMode="decimal"
                        required={q.isRequired}
                        placeholder="Enter number..."
                        value={val}
                        onChange={(e) =>
                          handleInputChange(q.id, sanitizeNumberInput(e.target.value))
                        }
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          border: "1px solid rgba(28,31,74,0.15)",
                          borderRadius: 8,
                          outline: "none",
                          fontSize: 14,
                        }}
                      />
                    )}

                    {q.fieldType === "url" && (
                      <input
                        type="url"
                        required={q.isRequired}
                        placeholder="https://example.com"
                        value={val}
                        onChange={(e) =>
                          handleInputChange(q.id, e.target.value)
                        }
                        style={{
                          width: "100%",
                          padding: "10px 12px",
                          border: "1px solid rgba(28,31,74,0.15)",
                          borderRadius: 8,
                          outline: "none",
                          fontSize: 14,
                        }}
                      />
                    )}

                    {q.fieldType === "date" &&
                      (() => {
                        const parsedDate =
                          val && !isNaN(Date.parse(val))
                            ? new Date(val)
                            : undefined;

                        const isDob = /dob|birth|born/i.test(q.fieldLabel || "");
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);

                        const disabledDates = isDob
                          ? (d: Date) => d > today || d < new Date("1900-01-01")
                          : (d: Date) => d <= today;

                        return (
                          <DatePicker
                            value={parsedDate}
                            onChange={(d) =>
                              handleInputChange(
                                q.id,
                                d ? format(d, "yyyy-MM-dd") : "",
                              )
                            }
                            disabledDates={disabledDates}
                            placeholder={
                              isDob ? "Select Date of Birth..." : "Select future date..."
                            }
                          />
                        );
                      })()}

                    {q.fieldType === "time" && (
                      <TimeSelect
                        value={val}
                        onChange={(newVal) => handleInputChange(q.id, newVal)}
                        placeholder="Select time..."
                      />
                    )}

                    {q.fieldType === "star_rating" && (
                      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                        {[1, 2, 3, 4, 5].map((star) => {
                          const active = Number(val) >= star;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() => handleInputChange(q.id, star)}
                              style={{
                                background: "none",
                                border: "none",
                                cursor: "pointer",
                                fontSize: 24,
                                color: active ? "var(--gold)" : "#ddd",
                                padding: 0,
                              }}
                            >
                              ★
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {q.fieldType === "single_select" && (
                      <div>
                        <Select
                          value={val}
                          onValueChange={(newVal) =>
                            handleInputChange(q.id, newVal)
                          }
                        >
                          <SelectTrigger className="w-full h-11 bg-white border border-gray-300 rounded-xl text-xs w-full flex items-center justify-between text-left whitespace-normal [&>span]:line-clamp-none [&>span]:block [&>span]:w-full text-[#1c1f4a] font-semibold hover:bg-gray-100/50">
                            <SelectValue placeholder="Select option..." />
                          </SelectTrigger>
                          <SelectContent>
                            {opts.map((opt) => (
                              <SelectItem
                                key={opt}
                                value={opt}
                                className="text-xs"
                              >
                                {opt}
                              </SelectItem>
                            ))}
                            {q.allowOther && (
                              <SelectItem value="Other" className="text-xs">
                                Other
                              </SelectItem>
                            )}
                          </SelectContent>
                        </Select>

                        {q.allowOther && val === "Other" && (
                          <input
                            type="text"
                            required={q.isRequired}
                            placeholder="Please specify..."
                            value={otherResponses[q.id] || ""}
                            onChange={(e) =>
                              handleOtherTextChange(q.id, e.target.value)
                            }
                            style={{
                              width: "100%",
                              marginTop: 8,
                              padding: "10px 12px",
                              border: "1px solid rgba(28,31,74,0.15)",
                              borderRadius: 8,
                              outline: "none",
                              fontSize: 14,
                            }}
                          />
                        )}
                      </div>
                    )}

                    {q.fieldType === "multi_select" && (
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                          marginTop: 8,
                        }}
                      >
                        {opts.map((opt) => {
                          const list: string[] = Array.isArray(val) ? val : [];
                          const checked = list.includes(opt);
                          return (
                            <label
                              key={opt}
                              className="flex items-center gap-2 text-xs font-semibold text-[#1c1f4a] cursor-pointer"
                            >
                              <Checkbox
                                checked={checked}
                                onCheckedChange={(checkedState) => {
                                  let newList = [...list];
                                  if (checkedState) {
                                    newList.push(opt);
                                  } else {
                                    newList = newList.filter(
                                      (item) => item !== opt,
                                    );
                                  }
                                  handleInputChange(q.id, newList);
                                }}
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        })}
                        {q.allowOther && (
                          <div className="flex flex-col gap-2">
                            <label className="flex items-center gap-2 text-xs font-semibold text-[#1c1f4a] cursor-pointer">
                              <Checkbox
                                checked={(Array.isArray(val)
                                  ? val
                                  : []
                                ).includes("Other")}
                                onCheckedChange={(checkedState) => {
                                  const list = Array.isArray(val) ? val : [];
                                  let newList = [...list];
                                  if (checkedState) {
                                    newList.push("Other");
                                  } else {
                                    newList = newList.filter(
                                      (item) => item !== "Other",
                                    );
                                  }
                                  handleInputChange(q.id, newList);
                                }}
                              />
                              <span>Other</span>
                            </label>

                            {(Array.isArray(val) ? val : []).includes(
                              "Other",
                            ) && (
                              <input
                                type="text"
                                required={q.isRequired}
                                placeholder="Please specify..."
                                value={otherResponses[q.id] || ""}
                                onChange={(e) =>
                                  handleOtherTextChange(q.id, e.target.value)
                                }
                                style={{
                                  width: "100%",
                                  marginTop: 8,
                                  padding: "10px 12px",
                                  border: "1px solid rgba(28,31,74,0.15)",
                                  borderRadius: 8,
                                  outline: "none",
                                  fontSize: 14,
                                }}
                              />
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {needsPayment && (
              <div
                style={{
                  marginTop: 28,
                  background: "rgba(232,150,46,0.03)",
                  border: "1px dashed rgba(232,150,46,0.25)",
                  borderRadius: 14,
                  padding: 20,
                  textAlign: "center",
                }}
              >
                <h4
                  style={{
                    fontSize: 14,
                    color: "var(--indigo)",
                    fontWeight: 600,
                    marginBottom: 8,
                  }}
                >
                  3. Pay {"₹"}{price} via UPI
                </h4>
                {upiLink ? (
                  <>
                    <p
                      style={{
                        fontSize: 12,
                        color: "var(--text-mid)",
                        lineHeight: 1.5,
                        margin: "0 0 14px 0",
                      }}
                    >
                      {isMobile
                        ? "Tap the button to pay in your UPI app, then upload the payment screenshot below."
                        : "Scan the QR code with any UPI app to pay, then upload the payment screenshot below."}
                    </p>
                    {isMobile ? (
                      <a
                        href={upiLink}
                        style={{
                          display: "inline-block",
                          padding: "12px 28px",
                          borderRadius: 12,
                          background: "var(--indigo)",
                          color: "white",
                          fontSize: 14,
                          fontWeight: 700,
                          textDecoration: "none",
                          marginBottom: 12,
                        }}
                      >
                        Pay {"₹"}{price} with UPI
                      </a>
                    ) : (
                      <div
                        style={{
                          width: 192,
                          padding: 6,
                          borderRadius: 10,
                          border: "1px solid #ddd",
                          background: "white",
                          margin: "0 auto 12px",
                        }}
                      >
                        <QRCodeSVG value={upiLink} size={180} level="M" />
                      </div>
                    )}
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        color: "var(--gold)",
                        display: "block",
                        marginBottom: 20,
                      }}
                    >
                      {currentPayment.payeeName} &middot; {currentPayment.upiId}
                    </span>
                  </>
                ) : (
                  <p
                    style={{
                      fontSize: 12,
                      color: "var(--text-mid)",
                      lineHeight: 1.5,
                      margin: "0 0 20px 0",
                    }}
                  >
                    Online payment is not available right now. Please contact
                    the organizers to pay {"₹"}{price}, then upload the payment
                    screenshot below.
                  </p>
                )}

                <div
                  style={{
                    textAlign: "left",
                    borderTop: "1px solid rgba(232,150,46,0.15)",
                    paddingTop: 16,
                  }}
                >
                  <label
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: "var(--indigo)",
                      display: "block",
                      marginBottom: 6,
                    }}
                  >
                    Upload Payment Screenshot Receipt{" "}
                    <span style={{ color: "var(--gold)" }}>*</span>
                  </label>
                  {receiptPreview ? (
                    <div className="relative border border-[#e8dcc4] bg-[#faf7f2]/30 rounded-xl p-4 flex flex-col items-center justify-center gap-3">
                      <img
                        src={receiptPreview}
                        alt="Receipt Preview"
                        className="w-32 h-32 object-cover rounded-lg border border-dashed border-[#e8dcc4]"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptFile(null);
                            setReceiptPreview(null);
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition"
                        >
                          Remove Image
                        </button>
                      </div>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-[#e8dcc4] hover:border-[#b86a16] bg-[#faf7f2]/10 hover:bg-[#faf7f2]/30 rounded-xl cursor-pointer transition p-4">
                      <div className="flex flex-col items-center justify-center pt-5 pb-6">
                        <svg
                          className="w-8 h-8 text-[#b86a16] mb-2 animate-bounce"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          xmlns="http://www.w3.org/2000/svg"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth="2"
                            d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                          ></path>
                        </svg>
                        <p className="mb-1 text-xs text-[#1c1f4a] font-semibold">
                          Click to upload payment receipt
                        </p>
                        <p className="text-[10px] text-gray-500">
                          PNG, JPG, or WEBP (Max 5MB)
                        </p>
                      </div>
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/webp"
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null;
                          setReceiptFile(file);
                          if (file) {
                            const reader = new FileReader();
                            reader.onloadend = () => {
                              setReceiptPreview(reader.result as string);
                            };
                            reader.readAsDataURL(file);
                          } else {
                            setReceiptPreview(null);
                          }
                        }}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                style={{
                  marginTop: 20,
                  background: "#fff5f5",
                  border: "1px solid #ffd8d8",
                  color: "#e03e3e",
                  padding: "10px 14px",
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                {errorMsg}
              </div>
            )}

            {(() => {
              const isSubmitDisabled =
                submitting || (subCategory.requiresBooking && !selectedSlot);
              return (
                <button
                  type="submit"
                  disabled={isSubmitDisabled}
                  style={{
                    marginTop: 28,
                    width: "100%",
                    background: isSubmitDisabled ? "#8c90ad" : "var(--indigo)",
                    color: "white",
                    padding: "12px 24px",
                    borderRadius: 100,
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: isSubmitDisabled ? "not-allowed" : "pointer",
                    transition: "background 0.2s",
                    border: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    boxShadow: isSubmitDisabled
                      ? "none"
                      : "0 4px 14px rgba(28,31,74,0.1)",
                    opacity: isSubmitDisabled ? 0.7 : 1,
                  }}
                  onMouseEnter={(e) => {
                    if (!isSubmitDisabled)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--gold)";
                  }}
                  onMouseLeave={(e) => {
                    if (!isSubmitDisabled)
                      (e.currentTarget as HTMLElement).style.background =
                        "var(--indigo)";
                  }}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin" size={16} /> Submitting
                      Reservation...
                    </>
                  ) : (
                    "Submit Registration"
                  )}
                </button>
              );
            })()}
          </form>
        </div>
      )}
    </div>
  );
}
