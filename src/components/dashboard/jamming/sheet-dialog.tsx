"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, RefreshCw, Sheet, UserCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/jamming/shared";
import type { SyncResult } from "@/lib/jamming/sheet-sync";
import { errorMessage } from "@/lib/utils";

function Step({ number, title, children }: { number: number; title: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1e1f4b] text-xs font-bold text-white">{number}</span>
      <div className="min-w-0 flex-1 space-y-2">
        <h3 className="text-sm font-semibold leading-6">{title}</h3>
        {children}
      </div>
    </section>
  );
}

/** Links one jamming to the team's Google Sheet and syncs it on demand. */
export function SheetDialog({ jamming, onClose }: { jamming: { id: string; title: string }; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [email, setEmail] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncedAt, setSyncedAt] = useState<string | null>(null);
  const [participants, setParticipants] = useState(true);
  const [leads, setLeads] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    void fetch(`/api/jammings/${jamming.id}/sheet`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message);
        setUrl(data.sheetUrl ?? "");
        setEmail(data.email);
        setSyncedAt(data.syncedAt);
      })
      .catch((err) => setProblem(errorMessage(err)))
      .finally(() => setLoading(false));
  }, [jamming.id]);

  const copy = (value: string) =>
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      toast.success("Address copied.");
      setTimeout(() => setCopied(false), 2000);
    });

  const sync = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem("");
    setResult(null);
    try {
      const res = await fetch(`/api/jammings/${jamming.id}/sheet`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetUrl: url, participants, leads }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "The sync did not finish.");
      setResult(data.result);
      setSyncedAt(new Date().toISOString());
      toast.success("Sheet updated.");
    } catch (err) {
      setProblem(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const tabs = [
    { name: "Participants", hint: "Booked and paid", icon: UserCheck, on: participants, set: setParticipants },
    { name: "Leads", hint: "Filled the form, not paid", icon: UserPlus, on: leads, set: setLeads },
  ];
  const summaries = [
    result?.participants && { name: "Participants", text: `${result.participants.added} new, ${result.participants.updated} updated` },
    result?.leads && { name: "Leads", text: `${result.leads.added} new, ${result.leads.updated} updated, ${result.leads.turnedPaid} turned paid` },
  ].filter(Boolean) as { name: string; text: string }[];
  const canOpen = url.startsWith("https://docs.google.com/spreadsheets/");

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="gap-5 sm:max-w-lg">
        <DialogHeader className="flex-row items-center gap-3 space-y-0 pr-8 text-left">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <Sheet className="h-5 w-5" />
          </span>
          <div className="min-w-0 space-y-1">
            <DialogTitle>Google Sheet</DialogTitle>
            <DialogDescription className="truncate">{jamming.title}</DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={sync} className="space-y-5">
          <Step number={1} title="Share your sheet with this address as Editor">
            {email ? (
              <div className="flex items-center gap-1 rounded-lg bg-muted py-1 pl-3 pr-1">
                <code className="min-w-0 flex-1 break-all text-xs">{email}</code>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 shrink-0" aria-label="Copy address" title="Copy address" onClick={() => copy(email)}>
                  {copied ? <Check className="text-emerald-700" /> : <Copy />}
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{loading ? "Loading…" : "Google Sheets is not set up on this site yet."}</p>
            )}
          </Step>

          <Step number={2} title={<label htmlFor="sheet-url">Paste the sheet link</label>}>
            <div className="flex gap-2">
              <Input id="sheet-url" type="url" required placeholder="https://docs.google.com/spreadsheets/d/…" value={url} onChange={(e) => setUrl(e.target.value)} disabled={loading} />
              {canOpen && (
                <Button asChild size="icon" variant="outline" className="shrink-0">
                  <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open sheet" title="Open sheet">
                    <ExternalLink />
                  </a>
                </Button>
              )}
            </div>
          </Step>

          <Step number={3} title="Choose what to sync">
            <div className="divide-y rounded-lg border">
              {tabs.map((tab) => (
                <label key={tab.name} className="flex cursor-pointer items-center gap-3 p-3">
                  <tab.icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{tab.name}</span>
                    <span className="block text-xs text-muted-foreground">{tab.hint}</span>
                  </span>
                  <Switch checked={tab.on} onCheckedChange={tab.set} />
                </label>
              ))}
            </div>
          </Step>

          {problem && <p role="alert" className="rounded-lg bg-[#b13b2f]/10 p-3 text-sm text-[#b13b2f]">{problem}</p>}
          {summaries.length > 0 && (
            <dl className="space-y-1 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
              {summaries.map((line) => (
                <div key={line.name} className="flex flex-wrap gap-x-2">
                  <dt className="font-semibold">{line.name}</dt>
                  <dd>{line.text}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="space-y-2 border-t pt-4">
            <Button type="submit" className="w-full" disabled={busy || loading || !email || (!participants && !leads)}>
              {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
              {busy ? "Syncing…" : syncedAt ? "Resync" : "Sync now"}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              {syncedAt ? `Last synced ${formatDateTime(syncedAt)}` : "Not synced yet"}
            </p>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
