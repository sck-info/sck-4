import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The terms for using this website and joining our sessions and events.",
};

export default function Terms() {
  return (
    <PolicyPage
      title="Terms & Conditions"
      intro="These terms apply when you use this website or book a session or event run by Sharath Chandra Kancherla. By using the site or booking, you agree to them."
      updated="27 December 2026"
      sections={[
        {
          heading: "Our services",
          body: ["We offer sessions, programs and events such as Bhajan Jamming, satsangs, workshops and personal guidance. Each one's date, venue, price and seats are shown when you book."],
        },
        {
          heading: "Booking and payment",
          points: [
            "Please give correct details, especially your mobile number, as confirmations are sent to it.",
            "A paid booking is confirmed only after the payment succeeds. Payments are in Indian Rupees and are processed by our payment provider.",
            "Seats may be limited and are given to confirmed bookings.",
            "Refunds and cancellations follow our Refunds & Cancellation policy.",
          ],
        },
        {
          heading: "Taking part",
          points: [
            "Please arrive on time and be respectful of others and of the venue.",
            "We may refuse or end someone's participation if their conduct disturbs or endangers others.",
          ],
        },
        {
          heading: "Health and wellbeing",
          body: ["Our sessions support general wellbeing and are not medical or psychological treatment. If you have a health condition, please consult a doctor before taking part and tell us beforehand."],
        },
        {
          heading: "Website content",
          body: ["The text, photos, videos and design on this website belong to Sharath Chandra Kancherla or their respective owners. Please do not copy or reuse them without permission."],
        },
        {
          heading: "Liability",
          body: ["We take reasonable care in running our sessions and website. To the extent the law allows, we are not liable for indirect losses, and our liability for a booking is limited to the amount you paid for it."],
        },
        {
          heading: "Law",
          body: ["These terms are governed by the laws of India. Courts in Hyderabad, Telangana, have jurisdiction."],
        },
        {
          heading: "Changes",
          body: ["We may update these terms. The version on this page on the day you book applies to that booking."],
        },
      ]}
    />
  );
}
