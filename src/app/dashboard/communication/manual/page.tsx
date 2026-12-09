"use client";

import React, { useState, useEffect, useMemo } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Send,
  Upload,
  Link as LinkIcon,
  Search,
  FileText,
  X,
  Users,
  MessageSquare,
  Image as ImageIcon,
  Video,
  Music,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/dashboard/page-header";
import { EmptyState } from "@/components/dashboard/empty-state";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";

const MEDIA_TYPES: { value: string; label: string; icon: LucideIcon }[] = [
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "image", label: "Image", icon: ImageIcon },
  { value: "video", label: "Video", icon: Video },
  { value: "audio", label: "Audio", icon: Music },
  { value: "document", label: "Document", icon: FileText },
];

const compressImageClient = (file: File, maxWidth = 1200, maxQuality = 0.7): Promise<File> => {
  return new Promise((resolve) => {
    if (!file.type.startsWith("image/") || file.type.includes("gif")) {
      return resolve(file);
    }

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;

        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);

        const targetType = "image/jpeg";
        const newName = file.name.replace(/\.[^/.]+$/, "") + ".jpg";

        canvas.toBlob(
          (blob) => {
            if (blob) {
              const compressedFile = new File([blob], newName, {
                type: targetType,
                lastModified: Date.now(),
              });
              resolve(compressedFile);
            } else {
              resolve(file);
            }
          },
          targetType,
          maxQuality
        );
      };
      img.onerror = () => resolve(file);
    };
    reader.onerror = () => resolve(file);
  });
};

interface ActiveUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
}

export default function ManualBroadcastPage() {
  const [users, setUsers] = useState<ActiveUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [customPhones, setCustomPhones] = useState("");

  // Message Form states
  const [message, setMessage] = useState("");
  const [mediaType, setMediaType] = useState("text"); // text, image, video, audio, document
  const [mediaSource, setMediaSource] = useState("url"); // url, upload
  const [mediaUrl, setMediaUrl] = useState("");

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileDetails, setFileDetails] = useState<{
    name: string;
    size: string;
    type: string;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Load active seekers (filtered by USER role on backend)
  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await fetch("/api/communication/users");
        if (!res.ok) throw new Error("Failed to load users");
        const json = await res.json();
        setUsers(json.data || []);
      } catch (err: any) {
        console.error(err);
        toast.error("Failed to load active seekers.");
      } finally {
        setLoadingUsers(false);
      }
    }
    loadUsers();
  }, []);

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
    );
  });

  const allFilteredSelected =
    filteredUsers.length > 0 && filteredUsers.every((u) => selectedUserIds.includes(u.id));

  const selectedUsers = users.filter((u) => selectedUserIds.includes(u.id));

  const recipientPhones = useMemo(() => {
    const selectedPhones = users
      .filter((u) => selectedUserIds.includes(u.id) && u.phone)
      .map((u) => u.phone as string);
    const typedPhones = customPhones
      .split(",")
      .map((p) => p.replace(/\D/g, ""))
      .filter(Boolean);
    return Array.from(new Set([...selectedPhones, ...typedPhones]));
  }, [users, selectedUserIds, customPhones]);

  const handleToggleUser = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id)
        ? prev.filter((userId) => userId !== id)
        : [...prev, id],
    );
  };

  const handleToggleAllFiltered = () => {
    const filteredIds = filteredUsers.map((u) => u.id);
    const allSelected = filteredIds.every((id) => selectedUserIds.includes(id));
    if (allSelected) {
      setSelectedUserIds((prev) =>
        prev.filter((id) => !filteredIds.includes(id)),
      );
    } else {
      setSelectedUserIds((prev) =>
        Array.from(new Set([...prev, ...filteredIds])),
      );
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file) {
      setFileDetails({
        name: file.name,
        size: (file.size / (1024 * 1024)).toFixed(2) + " MB",
        type: file.type,
      });

      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setFilePreview(reader.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        setFilePreview(null);
      }
    } else {
      setFileDetails(null);
      setFilePreview(null);
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    setFileDetails(null);
    const fileInput = document.getElementById(
      "manual-file-input",
    ) as HTMLInputElement;
    if (fileInput) fileInput.value = "";
  };

  const handleSend = async () => {
    const allRecipientPhones = recipientPhones;

    if (allRecipientPhones.length === 0) {
      toast.error(
        "Please select at least one seeker or provide a custom phone number.",
      );
      return;
    }

    setSending(true);
    try {
      let fileToUpload = selectedFile;
      if (mediaType === "image" && mediaSource === "upload" && selectedFile) {
        fileToUpload = await compressImageClient(selectedFile);
      }

      const formData = new FormData();
      formData.append("phone", JSON.stringify(allRecipientPhones));
      formData.append("message", message.trim());
      formData.append("mediaType", mediaType);
      formData.append("mediaSource", mediaSource);

      if (mediaType !== "text") {
        if (mediaSource === "url") {
          if (!mediaUrl.trim()) {
            toast.error("Please enter a media URL.");
            setSending(false);
            return;
          }
          formData.append("mediaUrl", mediaUrl.trim());
        } else {
          if (!fileToUpload) {
            toast.error("Please select a media file to upload.");
            setSending(false);
            return;
          }
          formData.append("file", fileToUpload);
        }
      }

      const res = await fetch("/api/communication/manual", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || "Failed to dispatch broadcast");
      }

      const json = await res.json();
      toast.success(
        `Broadcast successfully sent to ${json.count || allRecipientPhones.length} active seekers!`,
      );

      setMessage("");
      setMediaUrl("");
      handleRemoveFile();
      setSelectedUserIds([]);
      setCustomPhones("");
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Failed to dispatch manual broadcast.");
    } finally {
      setSending(false);
    }
  };

  const recipientCount = recipientPhones.length;
  const canSend = recipientCount > 0 && !sending;
  const mediaLabel = MEDIA_TYPES.find((m) => m.value === mediaType)?.label ?? "Text";

  return (
    <div className="w-full">
      <PageHeader
        title="Manual WhatsApp Broadcast"
        description="Send an instant message, image, video, audio or document to selected seekers. Nothing is stored in the database."
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (recipientCount === 0) {
            toast.error("Select at least one seeker or enter a phone number.");
            return;
          }
          setConfirmOpen(true);
        }}
        className="w-full"
      >
        <div className="space-y-6">
          {/* ---------- 1. Recipients ---------- */}
          <Card>
            <CardHeader>
              <CardTitle>1. Recipients</CardTitle>
              <CardDescription>
                Pick active seekers, or add phone numbers manually.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    type="search"
                    aria-label="Filter seekers"
                    placeholder="Filter seekers by name or email…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleToggleAllFiltered}
                  disabled={filteredUsers.length === 0}
                >
                  {allFilteredSelected ? "Deselect" : "Select"} all
                  {searchQuery ? " filtered" : ""}
                </Button>
              </div>

              {selectedUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 p-2">
                  {selectedUsers.map((u) => (
                    <Badge key={u.id} variant="secondary" className="gap-1 pr-1 font-normal">
                      {u.name}
                      <button
                        type="button"
                        onClick={() => handleToggleUser(u.id)}
                        aria-label={`Remove ${u.name}`}
                        className="rounded-full p-0.5 hover:bg-black/10"
                      >
                        <X className="size-3" />
                      </button>
                    </Badge>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="ml-auto h-6 px-2 text-xs"
                    onClick={() => setSelectedUserIds([])}
                  >
                    Clear all
                  </Button>
                </div>
              )}

              <div className="max-h-64 overflow-y-auto rounded-lg border">
                {loadingUsers ? (
                  <div className="space-y-2 p-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <Skeleton key={i} className="h-10 w-full" />
                    ))}
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <EmptyState
                    icon={Users}
                    title="No matching seekers"
                    description="Try a different name or email."
                    className="py-8"
                  />
                ) : (
                  <ul className="grid divide-y md:grid-cols-2 md:divide-y-0">
                    {filteredUsers.map((u) => {
                      const checked = selectedUserIds.includes(u.id);
                      return (
                        <li key={u.id}>
                          <label
                            className={`flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-gray-50 ${
                              checked ? "bg-accent/40" : ""
                            }`}
                          >
                            <Checkbox
                              checked={checked}
                              onCheckedChange={() => handleToggleUser(u.id)}
                              aria-label={`Select ${u.name}`}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium">{u.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {u.phone || u.email}
                              </span>
                            </span>
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="custom-phones">Additional phone numbers</Label>
                <Input
                  id="custom-phones"
                  type="text"
                  inputMode="tel"
                  placeholder="919876543210, 919812345678"
                  value={customPhones}
                  onChange={(e) => setCustomPhones(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Comma-separated. Include the country code (91 for India) with no plus sign,
                  spaces or hyphens.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ---------- 2. Message ---------- */}
          <Card>
            <CardHeader>
              <CardTitle>2. Message</CardTitle>
              <CardDescription>Choose what to send, then write the text.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <Tabs value={mediaType} onValueChange={setMediaType}>
                <TabsList className="h-auto w-full flex-wrap justify-start">
                  {MEDIA_TYPES.map((m) => (
                    <TabsTrigger key={m.value} value={m.value} className="flex-none">
                      <m.icon className="size-4" />
                      {m.label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>

              {mediaType !== "text" && (
                <div className="space-y-3 rounded-lg border p-4">
                  <RadioGroup
                    value={mediaSource}
                    onValueChange={setMediaSource}
                    className="flex flex-wrap gap-x-6 gap-y-2"
                  >
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <RadioGroupItem value="url" /> Link to a file
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <RadioGroupItem value="upload" /> Upload a file
                    </label>
                  </RadioGroup>

                  {mediaSource === "url" ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="media-url">Public file URL</Label>
                      <div className="relative">
                        <LinkIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="media-url"
                          type="url"
                          placeholder="https://example.com/file.pdf"
                          value={mediaUrl}
                          onChange={(e) => setMediaUrl(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                    </div>
                  ) : selectedFile ? (
                    <div className="flex items-center gap-3 rounded-lg border bg-muted/30 p-3">
                      {filePreview ? (
                        <img
                          src={filePreview}
                          alt="Upload preview"
                          className="size-14 shrink-0 rounded-md border object-cover"
                        />
                      ) : (
                        <span className="flex size-14 shrink-0 items-center justify-center rounded-md border bg-background">
                          <FileText className="size-6 text-muted-foreground" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{fileDetails?.name}</p>
                        <p className="text-xs text-muted-foreground">{fileDetails?.size}</p>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={handleRemoveFile}
                        aria-label="Remove file"
                      >
                        <X />
                      </Button>
                    </div>
                  ) : (
                    <label className="flex h-32 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-center transition-colors hover:border-[#b86a16] hover:bg-gray-50">
                      <Upload className="size-5 text-muted-foreground" />
                      <span className="text-sm font-medium">Click to choose a file</span>
                      <span className="text-xs text-muted-foreground">
                        Image, video, audio or document (max 200MB)
                      </span>
                      <input
                        id="manual-file-input"
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="message-body">
                  {mediaType === "text" ? "Message" : "Caption (optional)"}
                </Label>
                <Textarea
                  id="message-body"
                  rows={6}
                  placeholder={
                    mediaType === "text"
                      ? "Write your WhatsApp message here…"
                      : "Add an optional caption for your attachment…"
                  }
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required={mediaType === "text"}
                />
                <p className="text-right text-xs text-muted-foreground">
                  {message.length} characters
                </p>
              </div>
            </CardContent>
            <CardFooter className="justify-between gap-3 border-t pt-6">
              <p className="text-sm text-muted-foreground">
                {recipientCount === 0
                  ? "No recipients selected"
                  : `${recipientCount} ${recipientCount === 1 ? "recipient" : "recipients"} · ${mediaLabel}`}
              </p>
              <Button type="submit" disabled={!canSend}>
                {sending ? <Loader2 className="animate-spin" /> : <Send />}
                {sending ? "Sending…" : "Send broadcast"}
              </Button>
            </CardFooter>
          </Card>
        </div>

      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="warning"
        icon={Send}
        title={`Send to ${recipientCount} ${recipientCount === 1 ? "recipient" : "recipients"}?`}
        description="This message goes out on WhatsApp immediately and can't be recalled."
        confirmLabel="Send now"
        onConfirm={() => {
          setConfirmOpen(false);
          void handleSend();
        }}
      />
    </div>
  );
}
