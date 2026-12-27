import type { Metadata } from "next";
import { PolicyPage } from "@/components/policy/policy-page";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What information this website collects, why, and who sees it.",
};

export default function PrivacyPolicy() {
  return (
    <PolicyPage
      title="Privacy Policy"
      intro="This website is run for Sharath Chandra Kancherla, Hyderabad, India. This page explains what we collect when you use it and what we do with it."
      updated="27 December 2026"
      sections={[
        {
          heading: "What we collect",
          points: [
            "Details you type into our forms: name, mobile number, email address and your answers to the questions asked.",
            "Details of your booking or registration, including its status and reference.",
            "For paid bookings, the payment reference, amount and status. Card, UPI and bank details are entered with the payment provider and are not stored by us.",
            "Basic technical information, such as your IP address, used to keep the site secure and to stop misuse.",
          ],
        },
        {
          heading: "Why we use it",
          points: [
            "To take and confirm your booking or enquiry.",
            "To contact you about it by phone, WhatsApp or email, including reminders, changes and cancellations.",
            "To follow up on a registration you started and did not finish.",
            "To handle payments and refunds, and to meet legal and accounting requirements.",
          ],
        },
        {
          heading: "Who sees it",
          body: [
            "Your information is seen by Sharath Kancherla and the team helping to run the sessions. We do not sell it.",
            "We use service providers to host the website, store data, keep working records, send messages and process payments (such as Razorpay). They receive only what is needed for that job. We may also share information when the law requires it.",
          ],
        },
        {
          heading: "Cookies",
          body: ["We use cookies and browser storage needed for the site to work, such as keeping you signed in and remembering a completed registration."],
        },
        {
          heading: "How long we keep it",
          body: ["We keep information for as long as it is needed for the purposes above or required by law."],
        },
        {
          heading: "Your choices",
          body: ["You can ask us to show, correct or delete your information, or to stop contacting you. Write to us through the Contact page and we will respond."],
        },
        {
          heading: "Changes",
          body: ["If this policy changes, the new version will appear on this page with a new date."],
        },
      ]}
    />
  );
}
