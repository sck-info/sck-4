"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Settings as SettingsIcon, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] text-xs text-[#5a5e7a] gap-2">
        <Loader2 className="w-8 h-8 text-[#b86a16] animate-spin" />
        <p>Loading settings...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-2xl space-y-6">
      <div className="border-b border-[#e8dcc4] pb-5">
        <h1 className="text-2xl font-bold text-[#1c1f4a] font-display flex items-center gap-3">
          <SettingsIcon className="w-6 h-6 text-[#b86a16]" /> Settings
        </h1>
        <p className="text-xs text-[#5a5e7a] mt-1">
          Payment details used to generate the UPI QR / Pay with UPI button on offering bookings.
        </p>
      </div>

      <div className="bg-white border border-[#e8dcc4]/60 rounded-3xl p-6 space-y-5 shadow-xs">
        <h2 className="text-xs font-bold text-[#1c1f4a] uppercase tracking-wider">Payment (UPI)</h2>

        <div className="space-y-1.5">
          <Label className="text-xs font-bold text-[#1c1f4a] uppercase tracking-wide">UPI ID</Label>
          <Input
            value={upiId}
            onChange={(e) => setUpiId(e.target.value)}
            placeholder="name@bank"
            className="border-[#e8dcc4] text-sm h-10 rounded-xl"
          />
          <p className="text-[11px] text-[#5a5e7a]">Payments from every offering go to this UPI ID.</p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs font-bold text-[#1c1f4a] uppercase tracking-wide">Payee name</Label>
          <Input
            value={payeeName}
            onChange={(e) => setPayeeName(e.target.value)}
            placeholder="Name shown in the UPI app"
            maxLength={100}
            className="border-[#e8dcc4] text-sm h-10 rounded-xl"
          />
        </div>

        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}

        <Button
          onClick={handleSave}
          disabled={saving || !dirty}
          className="bg-[#b86a16] hover:bg-[#b86a16]/90 text-white text-xs font-bold rounded-xl h-10 px-5 gap-1.5 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save changes
        </Button>
      </div>
    </div>
  );
}
