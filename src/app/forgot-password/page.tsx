"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Mail, Phone, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthShell } from "@/components/auth/auth-shell";
import { toast } from "sonner";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";

type Step = "choose" | "input" | "done";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("choose");
  const [method, setMethod] = useState<"email" | "whatsapp" | null>(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getPhoneNumber = () => {
    if (!phone) return { number: "", code: "" };
    const cleaned = phone.replace(/\D/g, "");
    const code = "91";
    const number = cleaned.startsWith(code) ? cleaned.slice(code.length) : cleaned;
    return { number, code };
  };

  const handleSend = async () => {
    if (method === "email" && !email) {
      setError("Please enter your email.");
      return;
    }
    if (method === "whatsapp") {
      const { number } = getPhoneNumber();
      if (number.length < 10) {
        setError("Please enter a valid 10-digit phone number.");
        return;
      }
    }

    setLoading(true);
    setError("");

    try {
      const body: any = { method };
      if (method === "email") body.email = email;
      else {
        const { number, code } = getPhoneNumber();
        body.phone = number;
        body.phoneCode = code;
      }

      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to send reset link.");
        return;
      }

      toast.success(data.message);
      setStep("done");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const title = step === "done" ? "Link sent" : "Reset password";
  const description =
    step === "choose"
      ? "How would you like to receive the reset link?"
      : step === "input"
      ? `Enter your ${method === "email" ? "email address" : "phone number"}.`
      : "Check your inbox or WhatsApp for the reset link.";

  return (
    <AuthShell
      title={title}
      description={description}
      footer={
        <Link href="/login" className="inline-flex items-center gap-1 font-semibold text-[#b86a16] hover:underline">
          <ArrowLeft className="size-3.5" />
          Back to sign in
        </Link>
      }
    >
      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {step === "choose" && (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => { setMethod("email"); setStep("input"); setError(""); }}
            className="flex w-full items-center gap-3 rounded-lg border bg-white p-3 text-left transition-colors hover:bg-muted/50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
              <Mail className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-[#1c1f4a]">Email</span>
              <span className="block text-xs text-[#5a5e7a]">Receive reset link via email</span>
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setMethod("whatsapp"); setStep("input"); setError(""); }}
            className="flex w-full items-center gap-3 rounded-lg border bg-white p-3 text-left transition-colors hover:bg-muted/50"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
              <Phone className="size-4 text-muted-foreground" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-[#1c1f4a]">WhatsApp</span>
              <span className="block text-xs text-[#5a5e7a]">Receive reset link via WhatsApp</span>
            </span>
          </button>
        </div>
      )}

      {step === "input" && (
        <div className="space-y-4">
          {method === "email" ? (
            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={loading}
                  className="h-10 pl-9"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone number</Label>
              <PhoneInput
                international
                defaultCountry="IN"
                countries={["IN"]}
                value={phone}
                onChange={(value) => setPhone(value || "")}
                disabled={loading}
                className="flex h-10 w-full items-center rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 [&_.PhoneInputCountrySelect]:cursor-pointer [&_.PhoneInputInput]:h-full [&_.PhoneInputInput]:min-w-0 [&_.PhoneInputInput]:flex-1 [&_.PhoneInputInput]:border-0 [&_.PhoneInputInput]:bg-transparent [&_.PhoneInputInput]:pl-2 [&_.PhoneInputInput]:text-sm [&_.PhoneInputInput]:outline-none"
              />
            </div>
          )}

          <Button
            type="button"
            onClick={handleSend}
            disabled={loading || (method === "email" && !email) || (method === "whatsapp" && !phone)}
            className="h-10 w-full bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
          >
            {loading ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Sending...
              </>
            ) : (
              "Send reset link"
            )}
          </Button>

          <button
            type="button"
            onClick={() => { setStep("choose"); setMethod(null); setError(""); }}
            className="w-full text-center text-sm font-semibold text-[#b86a16] hover:underline"
          >
            Choose a different method
          </button>
        </div>
      )}

      {step === "done" && (
        <div className="space-y-4">
          <Alert>
            <CheckCircle2 className="size-4" />
            <AlertDescription>
              If an account exists with that {method === "email" ? "email" : "phone number"}, you will receive a
              reset link shortly.
            </AlertDescription>
          </Alert>
          <Button asChild className="h-10 w-full bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </div>
      )}
    </AuthShell>
  );
}
