import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Refunds & Cancellation",
  description: "When a booking can be cancelled and how refunds are made.",
};

export default function RefundPolicy() {
  return (
    <PolicyPage
      title="Refunds & Cancellation"
      intro="This policy applies to paid bookings for our sessions and events."
      updated="27 December 2026"
      sections={[
        {
          heading: "If we cancel or reschedule",
          points: [
            "If we cancel a session or event, you get a full refund.",
            "If we change its date or time and you cannot attend, you get a full refund when you tell us before the new date.",
          ],
        },
        {
          heading: "If you cancel",
          points: [
            "Ask at least 48 hours before the start time to get a full refund.",
            "Within 48 hours of the start time, or if you do not attend, the fee is not refunded.",
          ],
        },
        {
          heading: "Payment problems",
          body: ["If money was taken but your booking was not confirmed, or you paid twice for the same booking, the extra amount is refunded in full."],
        },
        {
          heading: "How refunds are made",
          points: [
            "Refunds go to the method you paid with.",
            "We process them within 7 working days of approving the request. Your bank may take a few more days to show the amount.",
          ],
        },
        {
          heading: "How to ask",
          body: ["Write to us through the Contact page with your name, mobile number and booking reference."],
        },
      ]}
    />
  );
}
