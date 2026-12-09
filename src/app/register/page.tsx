"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { format } from "date-fns";
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  ShieldCheck,
  Venus,
  Mars,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AuthShell } from "@/components/auth/auth-shell";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "sonner";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";

type Step = "details" | "otp";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") || searchParams.get("callbackUrl") || "/";

  const [step, setStep] = useState<Step>("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState<string>("");
  const [gender, setGender] = useState<string>("");
  const [dateOfBirth, setDateOfBirth] = useState<Date | undefined>();
  const [age, setAge] = useState<string>("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const getPhoneNumber = () => {
    if (!phone) return { number: "", code: "" };
    const cleaned = phone.replace(/\D/g, "");
    const code = "91";
    const number = cleaned.startsWith(code) ? cleaned.slice(code.length) : cleaned;
    return { number, code };
  };

  const handleRegister = async () => {
    if (!name || !email || !password || !confirmPassword) {
      setError("All fields are required.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (!phone) {
      setError("Please enter your phone number.");
      return;
    }

    const { number, code } = getPhoneNumber();
    if (number.length < 10) {
      setError("Please enter a valid 10-digit phone number.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          phone: number,
          phoneCode: code,
          gender: gender || null,
          dateOfBirth: dateOfBirth ? format(dateOfBirth, "yyyy-MM-dd") : null,
          age: age ? parseInt(age) : null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Registration failed.");
        return;
      }

      toast.success("OTP sent to your WhatsApp!");
      setStep("otp");
    } catch {
      setError("Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length !== 6) {
      setError("Please enter a valid 6-digit OTP.");
      return;
    }

    setLoading(true);
    setError("");

    const { number } = getPhoneNumber();

    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: number, otp }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Invalid OTP.");
        return;
      }

      toast.success("Phone verified! Logging you in...");

      const signInRes = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (signInRes?.error) {
        setError("Auto-login failed. Please sign in manually.");
        router.push(`/login${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`);
        return;
      }

      window.location.href = redirect;
    } catch {
      setError("Failed to verify OTP. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setLoading(true);
    setError("");

    const { number, code } = getPhoneNumber();

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: number, phoneCode: code }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to resend OTP.");
        return;
      }

      toast.success("OTP resent to your WhatsApp!");
    } catch {
      setError("Failed to resend OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === "details") {
      await handleRegister();
    } else {
      await handleVerifyOtp();
    }
  };

  const loginHref = `/login${redirect !== "/" ? `?redirect=${encodeURIComponent(redirect)}` : ""}`;
  const iconCls = "pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground";
  const eyeBtnCls =
    "absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-[#1c1f4a]";

  return (
    <AuthShell
      maxWidth="max-w-lg"
      title={step === "details" ? "Create your account" : "Verify your phone"}
      description={
        step === "details"
          ? "Fill in your details to register."
          : "Enter the OTP sent to your WhatsApp. (Note: It might take 1 to 3 minutes to receive the OTP)"
      }
      footer={
        step === "details" ? (
          <>
            Already have an account?{" "}
            <Link href={loginHref} className="font-semibold text-[#b86a16] hover:underline">
              Sign in
            </Link>
          </>
        ) : undefined
      }
    >
      <div className="mb-5 flex items-center gap-2" aria-label={`Step ${step === "details" ? 1 : 2} of 2`}>
        <div className="h-1 flex-1 rounded bg-[#1c1f4a]" />
        <div className={`h-1 flex-1 rounded ${step === "otp" ? "bg-[#1c1f4a]" : "bg-[#1c1f4a]/15"}`} />
        <span className="text-xs text-[#5a5e7a]">{step === "details" ? "1" : "2"}/2</span>
      </div>

      {error && (
        <Alert variant="destructive" className="mb-5">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {step === "details" ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <div className="relative">
                  <User className={iconCls} />
                  <Input
                    id="name"
                    type="text"
                    required
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={loading}
                    className="h-10 pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <div className="relative">
                  <Mail className={iconCls} />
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

              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone number</Label>
                <PhoneInput
                  id="phone"
                  international
                  defaultCountry="IN"
                  countries={["IN"]}
                  value={phone}
                  onChange={(value) => setPhone(value || "")}
                  disabled={loading}
                  className="flex h-10 w-full min-w-0 items-center rounded-md border border-input bg-white shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 [&_.PhoneInputCountry]:ml-3 [&_.PhoneInputCountrySelect]:cursor-pointer [&_input]:h-full [&_input]:w-full [&_input]:min-w-0 [&_input]:border-0 [&_input]:bg-transparent [&_input]:pl-2 [&_input]:text-sm [&_input]:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Gender</Label>
                <Select value={gender} onValueChange={setGender} disabled={loading}>
                  <SelectTrigger className="h-10 w-full bg-white">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">
                      <span className="flex items-center gap-2"><Mars className="size-3.5" /> Male</span>
                    </SelectItem>
                    <SelectItem value="Female">
                      <span className="flex items-center gap-2"><Venus className="size-3.5" /> Female</span>
                    </SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Date of birth</Label>
                <div className="[&_button]:h-10 [&_button]:w-full [&_button]:rounded-md [&_button]:border-input [&_button]:bg-white [&_button]:text-sm [&_button]:shadow-xs [&_svg]:text-muted-foreground">
                  <DatePicker
                    value={dateOfBirth}
                    onChange={(d) => {
                      setDateOfBirth(d);
                      if (d) {
                        const calculated = new Date().getFullYear() - d.getFullYear();
                        setAge(calculated.toString());
                      }
                    }}
                    disabled={loading}
                    disabledDates={(d) => d > new Date()}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="age">Age</Label>
                <Input
                  id="age"
                  type="text"
                  placeholder="Enter age"
                  value={age}
                  onChange={(e) => {
                    setAge(e.target.value);
                    if (e.target.value) {
                      const yr = new Date().getFullYear() - parseInt(e.target.value);
                      setDateOfBirth(new Date(yr, 0, 1));
                    }
                  }}
                  disabled={loading}
                  className="h-10"
                />
                {age && (
                  <p className="text-xs text-muted-foreground">
                    Age provided. DOB is auto-calculated and may not be exact.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className={iconCls} />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    className="h-10 pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className={eyeBtnCls}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="confirmPassword">Confirm password</Label>
                <div className="relative">
                  <Lock className={iconCls} />
                  <Input
                    id="confirmPassword"
                    type={showConfirmPassword ? "text" : "password"}
                    required
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    disabled={loading}
                    className="h-10 pl-9 pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                    className={eyeBtnCls}
                    tabIndex={-1}
                  >
                    {showConfirmPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading || !name || !email || !phone || !password || !confirmPassword}
              className="h-10 w-full bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Registering...
                </>
              ) : (
                "Register"
              )}
            </Button>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <Label htmlFor="otp">OTP code</Label>
              <div className="relative">
                <ShieldCheck className={iconCls} />
                <Input
                  id="otp"
                  type="text"
                  required
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  disabled={loading}
                  className="h-10 pl-9 text-center font-semibold tracking-[0.4em]"
                />
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading || otp.length !== 6}
              className="h-10 w-full bg-[#1c1f4a] text-white hover:bg-[#1c1f4a]/90"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" /> Verifying...
                </>
              ) : (
                "Verify & Login"
              )}
            </Button>

            <button
              type="button"
              onClick={handleResendOtp}
              disabled={loading}
              className="w-full text-sm font-semibold text-[#b86a16] hover:underline disabled:opacity-50"
            >
              Resend OTP
            </button>
          </>
        )}
      </form>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-white">
          <Loader2 className="size-8 animate-spin text-[#b86a16]" />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
