"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Settings as SettingsIcon, Loader2, Save, QrCode, RotateCcw, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { useRealtime } from "@/hooks/useRealtime";
import { UPI_ID_REGEX } from "@/lib/settings-shared";

export default function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [upiId, setUpiId] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [saved, setSaved] = useState({ upiId: "", payeeName: "" });
  const [error, setError] = useState("");

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      const p = json.data.payment;
      setSaved(p);
      // Don't overwrite what the admin is typing during a silent realtime refresh.
      if (!silent) {
        setUpiId(p.upiId);
        setPayeeName(p.payeeName);
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to load settings");
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useRealtime(["settings"], () => load(true));

  const dirty = upiId.trim() !== saved.upiId || payeeName.trim() !== saved.payeeName;

  const handleReset = () => {
    setUpiId(saved.upiId);
    setPayeeName(saved.payeeName);
    setError("");
  };

  const handleSave = async () => {
    setError("");
    if (!UPI_ID_REGEX.test(upiId.trim())) {
      setError("Enter a valid UPI ID, like name@bank");
      return;
    }
    if (!payeeName.trim()) {
      setError("Payee name is required");
      return;
    }
    try {
      setSaving(true);
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ upiId: upiId.trim(), payeeName: payeeName.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save settings");
      setSaved(json.data.payment);
      toast.success("Settings saved.");
    } catch (err: any) {
      setError(err?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageLoader rows={3} />;
  }

  return (
    <div className="w-full">
      <PageHeader
        icon={SettingsIcon}
        title="Settings"
        description="Site-wide configuration for your dashboard."
      />

      <form
        className="max-w-3xl"
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
      >
        <Card>
          <CardHeader>
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-[#b86a16]">
                <QrCode className="size-5" />
              </span>
              <div className="space-y-1">
                <CardTitle>Payments (UPI)</CardTitle>
                <CardDescription>
                  Used to generate the UPI QR code and the &ldquo;Pay with UPI&rdquo; button on
                  offering bookings. Every offering pays to this UPI ID.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="upi-id">UPI ID</Label>
                <Input
                  id="upi-id"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@bank"
                  autoComplete="off"
                  aria-invalid={!!error && !UPI_ID_REGEX.test(upiId.trim())}
                />
                <p className="text-xs text-muted-foreground">For example, name@okhdfcbank.</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="payee-name">Payee name</Label>
                <Input
                  id="payee-name"
                  value={payeeName}
                  onChange={(e) => setPayeeName(e.target.value)}
                  placeholder="Name shown in the UPI app"
                  maxLength={100}
                  aria-invalid={!!error && !payeeName.trim()}
                />
                <p className="text-xs text-muted-foreground">
                  Shown to the payer when they confirm the payment.
                </p>
              </div>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
          </CardContent>

          <CardFooter className="flex items-center justify-between gap-3 border-t pt-6">
            <p className="text-xs text-muted-foreground">
              {dirty ? "You have unsaved changes." : "All changes saved."}
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={handleReset} disabled={!dirty || saving}>
                <RotateCcw /> Reset
              </Button>
              <Button type="submit" disabled={saving || !dirty}>
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                Save changes
              </Button>
            </div>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}
