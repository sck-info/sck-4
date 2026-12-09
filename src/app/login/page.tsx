"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { Eye, EyeOff, Loader2, Lock, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthShell } from "@/components/auth/auth-shell";
import { toast } from "sonner";

const REMEMBER_KEY = "login-remembered-id";

function LoginForm() {
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || searchParams.get("callbackUrl") || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Pre-fill the email/phone remembered after the last successful sign-in.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_KEY);
      if (saved) setEmail(saved);
    } catch {}
  }, []);

  const isEmail = email.includes("@");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");

    try {
      const preRes = await fetch("/api/auth/prelogin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const preData = await preRes.json();

      if (preData.status === "ACCOUNT_NOT_FOUND") {
        setError("Account not found. Please check your email/phone or register.");
        setLoading(false);
        return;
      }

      if (preData.status === "ACCOUNT_DEACTIVATED") {
        setError("Your account has been deactivated. Please contact support.");
        setLoading(false);
        return;
      }

      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (res?.error) {
        setError("Wrong password. Please try again.");
      } else {
        try {
          if (remember) window.localStorage.setItem(REMEMBER_KEY, email);
          else window.localStorage.removeItem(REMEMBER_KEY);
        } catch {}
        toast.success("Successfully logged in!");
        window.location.href = redirect;
      }
    } catch (err) {
      console.error(err);
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const registerHref = `/register${redirect !== "/dashboard" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`;

  return (
    <AuthShell
      title="Welcome back"
      description="Sign in with your email or phone number."
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link href={registerHref} className="font-semibold text-[#b86a16] hover:underline">
            Create one
          </Link>
        </>
      }
    >
      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email or phone number</Label>
          <div className="relative">
            {isEmail ? (
              <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            ) : (
              <Phone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            )}
            <Input
              id="email"
              type="text"
              required
              autoComplete="username"
              placeholder="you@example.com or phone number"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              className="h-10 pl-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link href="/forgot-password" className="text-xs font-semibold text-[#b86a16] hover:underline">
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              className="h-10 pl-9 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-[#1c1f4a]"
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Checkbox
            id="remember"
            checked={remember}
            onCheckedChange={(v) => setRemember(v === true)}
            disabled={loading}
          />
          <Label htmlFor="remember" className="cursor-pointer font-normal text-[#5a5e7a]">
            Remember me on this device
          </Label>
        </div>

        <Button
          type="submit"
          disabled={loading || !email || !password}
          className="h-10 w-full bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
        >
          {loading ? (
            <>
              <Loader2 className="size-4 animate-spin" /> Signing in...
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-white">
          <Loader2 className="size-8 animate-spin text-[#b86a16]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
