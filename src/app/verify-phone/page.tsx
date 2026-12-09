"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthShell } from "@/components/auth/auth-shell";
import { toast } from "sonner";

function VerifyPhoneContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || searchParams.get("callbackUrl") || "/dashboard";
  const { data: session, status, update } = useSession();
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push(`/login${redirect !== "/dashboard" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`);
    }
  }, [status, router, redirect]);

  useEffect(() => {
    if (status === "authenticated" && session?.user?.isPhoneVerified) {
      router.push(redirect);
    }
  }, [status, session, router, redirect]);

  if (status === "loading" || !session?.user) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-white">
        <Loader2 className="size-8 animate-spin text-[#b86a16]" />
      </div>
    );
  }

  if (session.user.isPhoneVerified) {
    return null;
  }

  const handleSendOtp = async () => {
    setSending(true);
    setError("");

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: session.user.phone,
          phoneCode: session.user.phoneCode,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to send OTP.");
        return;
      }

      toast.success("OTP sent to your WhatsApp!");
    } catch {
      setError("Failed to send OTP. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length !== 6) {
      setError("Please enter a valid 6-digit OTP.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: session.user.phone, otp }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Invalid OTP.");
        return;
      }

      toast.success("Phone verified!");

      await update({ isPhoneVerified: true });

      window.location.href = redirect;
    } catch {
      setError("Failed to verify OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Verify your phone"
      description="Enter the OTP sent to your WhatsApp. It might take 1 to 3 minutes to arrive."
      footer={
        <Link href="/login" className="font-semibold text-[#b86a16] hover:underline">
          Back to sign in
        </Link>
      }
    >
      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="otp">OTP code</Label>
          <div className="relative">
            <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="otp"
              type="text"
              inputMode="numeric"
              required
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              disabled={loading}
              className="h-10 pl-9 tracking-[0.3em] placeholder:tracking-normal"
            />
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            onClick={handleSendOtp}
            disabled={sending}
            variant="outline"
            className="h-10 flex-1"
          >
            {sending ? <Loader2 className="size-4 animate-spin" /> : "Send OTP"}
          </Button>

          <Button
            type="button"
            onClick={handleVerifyOtp}
            disabled={loading || otp.length !== 6}
            className="h-10 flex-1 bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
          >
            {loading ? <Loader2 className="size-4 animate-spin" /> : "Verify"}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

export default function VerifyPhonePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-white">
          <Loader2 className="size-8 animate-spin text-[#b86a16]" />
        </div>
      }
    >
      <VerifyPhoneContent />
    </Suspense>
  );
}
