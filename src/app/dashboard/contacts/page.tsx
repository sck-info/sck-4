"use client";

import React, { useState, useEffect, useCallback, Suspense, useRef } from "react";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import {
  Mail,
  Phone,
  MapPin,
  Contact,
  Plus,
  Trash2,
  Pencil,
  Loader2,
  AlertCircle,
  AlertTriangle,
  MoreHorizontal,
  CheckCircle2,
} from "lucide-react";
import { getJsonOrError } from "@/lib/utils";
import { FaInstagram, FaLinkedin, FaYoutube } from "react-icons/fa";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";

type ContactRow = {
  id: string;
  email: string | null;
  phone: string | null;
  location: string | null;
  instagramLink: string | null;
  linkedinLink: string | null;
  youtubeLink: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

function ContactsCrudPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";

  const pushParams = useCallback((params: URLSearchParams, replace = false) => {
    const url = `${pathname}?${params.toString()}`;
    if (replace) router.replace(url);
    else router.push(url);
  }, [pathname, router]);

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    if (!params.has("page")) {
      params.set("page", "1");
      changed = true;
    }
    if (!params.has("limit")) {
      params.set("limit", String(DEFAULT_PAGE_LIMIT));
      changed = true;
    }
    if (changed) {
      pushParams(params, true);
    }
  }, [pathname, router, searchParams, pushParams]);

  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const isInitialLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [error, setError] = useState("");

  // Delete State
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [blockedDeleteReason, setBlockedDeleteReason] = useState<string | null>(null);

  // Form State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    email: "",
    phone: "",
    location: "",
    instagramLink: "",
    linkedinLink: "",
    youtubeLink: "",
    isActive: true,
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");

  const fetchContacts = useCallback(async () => {
    try {
      setError("");
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const res = await fetch(`/api/contacts?page=${page}&limit=${limit}`);
      if (!res.ok) throw new Error("Failed to load contacts");
      const result = await res.json();
      setContacts(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      setError(err.message || "An error occurred while fetching contacts.");
    } finally {
      setLoading(false);
    }
  }, [page, limit]);

  useEffect(() => {
    fetchContacts();
  }, [fetchContacts]);

  // Realtime hook to automatically update on db mutations
  useRealtime(["contacts"], () => {
    console.log(
      "[Realtime Trigger] Contacts updated in DB, refetching list...",
    );
    fetchContacts();
  });

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormData({
      email: "",
      phone: "",
      location: "",
      instagramLink: "",
      linkedinLink: "",
      youtubeLink: "",
      isActive: contacts.length === 0, // auto active if first record
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleOpenEdit = (contact: ContactRow) => {
    setEditingId(contact.id);
    setFormData({
      email: contact.email || "",
      phone: contact.phone || "",
      location: contact.location || "",
      instagramLink: contact.instagramLink || "",
      linkedinLink: contact.linkedinLink || "",
      youtubeLink: contact.youtubeLink || "",
      isActive: contact.isActive,
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleTriggerDelete = (id: string) => {
    setDeletingId(id);
    setDeleteDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    try {
      const res = await fetch(`/api/contacts/${deletingId}`, {
        method: "DELETE",
      });
      const data = await getJsonOrError(res, "Failed to delete contact");
      setContacts((prev) => prev.filter((c) => c.id !== deletingId));
      toast.success("Contact details deleted successfully!");
    } catch (err: any) {
      if (err.message && err.message.includes("dependency_conflict")) {
        setBlockedDeleteReason("This contact detail set cannot be deleted because it is still referenced by other active records.");
      } else {
        toast.error(err.message || "Failed to delete contact.");
      }
    } finally {
      setDeleteDialogOpen(false);
      setDeletingId(null);
    }
  };

  const handleToggleActive = async (contact: ContactRow) => {
    if (contact.isActive) return; // already active

    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: contact.email || "",
          phone: contact.phone || "",
          location: contact.location || "",
          instagramLink: contact.instagramLink || "",
          linkedinLink: contact.linkedinLink || "",
          youtubeLink: contact.youtubeLink || "",
          isActive: true,
        }),
      });

      const data = await getJsonOrError(res, "Failed to activate contact set");
      toast.success("Contact details activated successfully!");
      fetchContacts();
    } catch (err: any) {
      toast.error(err.message || "Failed to activate contact set.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError("");

    // Validate social URLs if provided using a robust URL helper
    const isValidUrl = (url: string) => {
      if (!url) return true;
      try {
        const parsed = new URL(url);
        return parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        return false;
      }
    };

    if (formData.instagramLink && !isValidUrl(formData.instagramLink)) {
      setFormError(
        "Instagram Link must be a valid URL (e.g. https://instagram.com/user).",
      );
      setFormLoading(false);
      return;
    }
    if (formData.linkedinLink && !isValidUrl(formData.linkedinLink)) {
      setFormError(
        "LinkedIn Link must be a valid URL (e.g. https://linkedin.com/in/user).",
      );
      setFormLoading(false);
      return;
    }
    if (formData.youtubeLink && !isValidUrl(formData.youtubeLink)) {
      setFormError(
        "YouTube Link must be a valid URL (e.g. https://youtube.com/@channel).",
      );
      setFormLoading(false);
      return;
    }

    try {
      const url = editingId ? `/api/contacts/${editingId}` : "/api/contacts";
      const method = editingId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      const data = await getJsonOrError(res, "Failed to save contact set");

      toast.success(
        editingId
          ? "Contact details updated successfully!"
          : "Contact details created successfully!",
      );
      setModalOpen(false);
      fetchContacts();
    } catch (err: any) {
      setFormError(err.message || "An error occurred.");
      toast.error(err.message || "Failed to save contact details.");
    } finally {
      setFormLoading(false);
    }
  };


  const socialLinks = (contact: ContactRow) => {
    const items = [
      { href: contact.instagramLink, label: "Instagram", Icon: FaInstagram },
      { href: contact.linkedinLink, label: "LinkedIn", Icon: FaLinkedin },
      { href: contact.youtubeLink, label: "YouTube", Icon: FaYoutube },
    ].filter((i) => !!i.href);
    if (items.length === 0) {
      return <span className="text-sm text-muted-foreground">None</span>;
    }
    return (
      <div className="flex items-center gap-1">
        {items.map(({ href, label, Icon }) => (
          <Button key={label} asChild variant="outline" size="icon-sm">
            <a
              href={href as string}
              target="_blank"
              rel="noopener noreferrer"
              title={label}
              aria-label={label}
            >
              <Icon />
            </a>
          </Button>
        ))}
      </div>
    );
  };

  const statusControl = (contact: ContactRow) =>
    contact.isActive ? (
      <StatusBadge tone="success">Active</StatusBadge>
    ) : (
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => handleToggleActive(contact)}
      >
        <CheckCircle2 /> Activate
      </Button>
    );

  const rowActions = (contact: ContactRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Contact actions">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuItem onSelect={() => handleOpenEdit(contact)}>
          <Pencil /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => handleTriggerDelete(contact.id)}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const dash = <span className="text-muted-foreground">—</span>;

  return (
    <div className="w-full">
      <PageHeader
        title="Contacts"
        description="Contact details (email, phone, location and social links) shown live on the landing page."
        actions={
          <Button onClick={handleOpenCreate}>
            <Plus /> Create contact
          </Button>
        }
      />

      {loading ? (
        <PageLoader rows={4} />
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : contacts.length === 0 ? (
        <Card>
          <EmptyState
            icon={Contact}
            title="No contact details"
            description="You don't have any contact details saved. Create your first contact set to display it live."
            action={
              <Button onClick={handleOpenCreate}>
                <Plus /> Create first set
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <TablePaginationFooter pagination={pagination} variant="top" />

          {/* Desktop table */}
          <Card className="hidden gap-0 overflow-hidden py-0 md:block">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="px-4">Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Social channels</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((contact) => (
                  <TableRow key={contact.id} className={contact.isActive ? "" : "bg-muted/30"}>
                    <TableCell className="px-4 py-3 text-sm font-medium">
                      {contact.email ? (
                        <span className="flex items-center gap-2">
                          <Mail className="size-4 shrink-0 text-muted-foreground" />
                          {contact.email}
                        </span>
                      ) : (
                        dash
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {contact.phone ? (
                        <span className="flex items-center gap-2">
                          <Phone className="size-4 shrink-0" />
                          {contact.phone}
                        </span>
                      ) : (
                        dash
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {contact.location ? (
                        <span className="flex items-center gap-2">
                          <MapPin className="size-4 shrink-0" />
                          {contact.location}
                        </span>
                      ) : (
                        dash
                      )}
                    </TableCell>
                    <TableCell>{socialLinks(contact)}</TableCell>
                    <TableCell>{statusControl(contact)}</TableCell>
                    <TableCell className="pr-4 text-right">{rowActions(contact)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {contacts.map((contact) => (
              <Card key={contact.id} className="gap-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex items-center gap-2 break-all font-medium">
                      <Mail className="size-4 shrink-0 text-muted-foreground" />
                      {contact.email || dash}
                    </p>
                    {contact.phone && (
                      <p className="flex items-center gap-2 text-muted-foreground">
                        <Phone className="size-4 shrink-0" />
                        {contact.phone}
                      </p>
                    )}
                    {contact.location && (
                      <p className="flex items-center gap-2 text-muted-foreground">
                        <MapPin className="size-4 shrink-0" />
                        {contact.location}
                      </p>
                    )}
                  </div>
                  {rowActions(contact)}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {socialLinks(contact)}
                  {statusControl(contact)}
                </div>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Edit contact details" : "Create contact details"}
            </DialogTitle>
            <DialogDescription>
              These details are displayed on the landing page when the set is active.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="sharath@gmail.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  disabled={formLoading}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone number</Label>
                <Input
                  id="phone"
                  type="text"
                  placeholder="+91 8374896261"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  disabled={formLoading}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="location">Location description</Label>
              <Input
                id="location"
                type="text"
                placeholder="Hyderabad, Telangana"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                disabled={formLoading}
              />
            </div>

            <div className="space-y-3 border-t pt-4">
              <p className="text-sm font-medium">Social media channels (URLs)</p>

              <div className="space-y-1.5">
                <Label htmlFor="instagramLink">Instagram link</Label>
                <Input
                  id="instagramLink"
                  type="text"
                  placeholder="https://www.instagram.com/profile"
                  value={formData.instagramLink}
                  onChange={(e) =>
                    setFormData({ ...formData, instagramLink: e.target.value })
                  }
                  disabled={formLoading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="linkedinLink">LinkedIn link</Label>
                <Input
                  id="linkedinLink"
                  type="text"
                  placeholder="https://www.linkedin.com/in/profile"
                  value={formData.linkedinLink}
                  onChange={(e) =>
                    setFormData({ ...formData, linkedinLink: e.target.value })
                  }
                  disabled={formLoading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="youtubeLink">YouTube link</Label>
                <Input
                  id="youtubeLink"
                  type="text"
                  placeholder="https://youtube.com/@profile"
                  value={formData.youtubeLink}
                  onChange={(e) =>
                    setFormData({ ...formData, youtubeLink: e.target.value })
                  }
                  disabled={formLoading}
                />
              </div>
            </div>

            <div className="flex items-start gap-3 border-t pt-4">
              <input
                type="checkbox"
                id="isActive"
                checked={formData.isActive}
                onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                disabled={formLoading}
                className="mt-0.5 size-4 cursor-pointer rounded accent-[#1c1f4a]"
              />
              <Label htmlFor="isActive" className="cursor-pointer font-normal leading-snug">
                Activate this contact set (instantly overrides other active sets)
              </Label>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={formLoading}
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="animate-spin" />}
                {formLoading ? "Saving..." : "Save details"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        tone="destructive"
        title="Delete this contact set?"
        description="This contact set will be permanently deleted. This action cannot be undone."
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
      />

      <AlertDialog
        open={!!blockedDeleteReason}
        onOpenChange={(open) => !open && setBlockedDeleteReason(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia tone="warning">
              <AlertTriangle />
            </AlertDialogMedia>
            <AlertDialogTitle>Deletion blocked</AlertDialogTitle>
            <AlertDialogDescription>{blockedDeleteReason}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Close</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function ContactsCrudPage() {
  return (
    <Suspense fallback={<PageLoader rows={4} />}>
      <ContactsCrudPageContent />
    </Suspense>
  );
}
