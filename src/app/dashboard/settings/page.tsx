"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import {
  Loader2,
  Plus,
  Search,
  MoreHorizontal,
  Pencil,
  Trash2,
  AlertCircle,
  SlidersHorizontal,
  Info,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card } from "@/components/ui/card";
import { FilterBar, FilterField } from "@/components/dashboard/filter-bar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { useRealtime } from "@/hooks/useRealtime";
import {
  SETTING_KEY_MESSAGE,
  SETTING_VALUE_MAX,
  validateSettingKey,
  validateSettingValue,
} from "@/lib/settings-registry";

type SettingRow = {
  key: string;
  value: string;
  updatedAt: string | null;
  system: boolean;
  placeholder: string | null;
};

const formatUpdated = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZone: "Asia/Kolkata",
      })
    : "Not set";

export default function SettingsPage() {
  const [rows, setRows] = useState<SettingRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Add / edit dialog. `editing` is null when creating a new setting.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SettingRow | null>(null);
  const [formKey, setFormKey] = useState("");
  const [formValue, setFormValue] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleting, setDeleting] = useState<SettingRow | null>(null);

  const load = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/settings");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load settings");
      setRows(json.data);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.key.toLowerCase().includes(q) ||
        r.value.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const openCreate = () => {
    setEditing(null);
    setFormKey("");
    setFormValue("");
    setFormError("");
    setDialogOpen(true);
  };

  const openEdit = (row: SettingRow) => {
    setEditing(row);
    setFormKey(row.key);
    setFormValue(row.value);
    setFormError("");
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    const key = formKey.trim();
    const value = formValue.trim();
    if (!editing) {
      const keyError = validateSettingKey(key);
      if (keyError) return setFormError(keyError);
    }
    const valueError = validateSettingValue(key, value);
    if (valueError) return setFormError(valueError);

    try {
      setSaving(true);
      const res = await fetch("/api/settings", {
        method: editing ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save setting");
      toast.success(editing ? "Setting updated." : "Setting created.");
      setDialogOpen(false);
      load(true);
    } catch (err: any) {
      setFormError(err?.message || "Failed to save setting");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    try {
      const res = await fetch("/api/settings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: deleting.key }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to delete setting");
      toast.success("Setting deleted.");
      load(true);
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete setting");
    } finally {
      setDeleting(null);
    }
  };

  const rowActions = (row: SettingRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${row.key}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onSelect={() => openEdit(row)}>
          <Pencil /> Edit value
        </DropdownMenuItem>
        {!row.system && (
          <DropdownMenuItem
            onSelect={() => setDeleting(row)}
            className="text-destructive focus:text-destructive"
          >
            <Trash2 /> Delete
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const keyCell = (row: SettingRow) => (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{row.key}</code>
        {row.system && <StatusBadge tone="info">Used by app</StatusBadge>}
      </div>
    </div>
  );

  const valueCell = (row: SettingRow) =>
    row.value ? (
      <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm">{row.value}</p>
    ) : (
      <span className="text-sm italic text-muted-foreground">Not set</span>
    );

  if (loading) return <PageLoader rows={4} />;

  return (
    <div className="w-full">
      <PageHeader
        title="Settings"
        description="Create and manage site-wide values. Each setting is a key and a value."
        actions={
          <Button onClick={openCreate}>
            <Plus /> Add setting
          </Button>
        }
      />

      <Alert className="mb-4">
        <Info />
        <AlertDescription>
          Don&apos;t store passwords, API keys or other secrets here. Setting values are not
          encrypted.
        </AlertDescription>
      </Alert>

      <FilterBar onApply={() => {}} onClear={() => setSearch("")} className="mb-4">
        <FilterField kind="search" label="Search" htmlFor="settings-search">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="settings-search"
              type="search"
              aria-label="Search settings"
              placeholder="Search by key or value…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
        </FilterField>
      </FilterBar>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={SlidersHorizontal}
            title={search ? "No matching settings" : "No settings yet"}
            description={
              search
                ? "Try a different search."
                : "Add your first setting to store a value you can use across the site."
            }
            action={
              search ? (
                <Button variant="outline" onClick={() => setSearch("")}>
                  Clear search
                </Button>
              ) : (
                <Button onClick={openCreate}>
                  <Plus /> Add setting
                </Button>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Key</TableHead>
                  <TableHead>Value</TableHead>
                  <TableHead>Last updated</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell className="max-w-sm whitespace-normal px-4 py-3 align-top">
                      {keyCell(row)}
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal py-3 align-top">
                      {valueCell(row)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-3 align-top text-sm text-muted-foreground">
                      {formatUpdated(row.updatedAt)}
                    </TableCell>
                    <TableCell className="py-3 pr-4 text-right align-top">
                      {rowActions(row)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {filtered.map((row) => (
              <Card key={row.key} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  {keyCell(row)}
                  {rowActions(row)}
                </div>
                {valueCell(row)}
                <p className="text-xs text-muted-foreground">
                  Updated: {formatUpdated(row.updatedAt)}
                </p>
              </Card>
            ))}
          </div>
        </>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit setting" : "Add setting"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Change the value. The key can't be changed."
                : "Give it a key to refer to it by, and a value."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="setting-key">Key</Label>
              <Input
                id="setting-key"
                value={formKey}
                onChange={(e) => setFormKey(e.target.value.toLowerCase())}
                placeholder="e.g. contact_email"
                disabled={!!editing || saving}
                autoComplete="off"
                className="font-mono text-sm"
              />
              {!editing && (
                <p className="text-xs text-muted-foreground">{SETTING_KEY_MESSAGE}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setting-value">Value</Label>
              <Textarea
                id="setting-value"
                rows={4}
                value={formValue}
                onChange={(e) => setFormValue(e.target.value)}
                placeholder={editing?.placeholder || "Enter a value"}
                maxLength={SETTING_VALUE_MAX}
                disabled={saving}
              />
              <p className="text-right text-xs text-muted-foreground">
                {formValue.length} / {SETTING_VALUE_MAX}
              </p>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="animate-spin" />}
                {editing ? "Save changes" : "Create setting"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        tone="destructive"
        title="Delete this setting?"
        description={
          <>
            <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{deleting?.key}</code> will be
            removed. Anything that reads it will no longer find a value.
          </>
        }
        confirmLabel="Delete"
        onConfirm={handleDelete}
      />
    </div>
  );
}
