"use client";

import React, {
  useState,
  useEffect,
  useCallback,
  useRef,
  Suspense,
} from "react";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";
import { useRealtime } from "@/hooks/useRealtime";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import TablePaginationFooter from "@/components/dashboard/TablePaginationFooter";
import { type PaginationMeta, DEFAULT_PAGE_LIMIT } from "@/lib/pagination";
import {
  Users,
  Loader2,
  AlertCircle,
  Mail,
  Phone,
  UserCheck,
  UserX,
  Search,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ShieldAlert,
} from "lucide-react";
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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { EmptyState } from "@/components/dashboard/empty-state";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";

type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  phoneCode: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  age: number | null;
  isActive: boolean;
  isPhoneVerified: boolean;
  image: string | null;
  createdAt: string | null;
};

function UserAvatar({ user }: { user: UserRow }) {
  return (
    <Avatar className="size-9">
      {user.image && <AvatarImage src={user.image} alt={user.name} />}
      <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
        {(user.name?.[0] || "U").toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );
}

function UsersPageContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // URL parameters
  const page = searchParams.get("page") || "1";
  const limit = searchParams.get("limit") || "25";
  const statusFilter = searchParams.get("status") || "all";
  const searchQuery = searchParams.get("search") || "";

  // Local filter states
  const [localSearch, setLocalSearch] = useState(searchQuery);
  const [localStatus, setLocalStatus] = useState(statusFilter);

  const pushParams = useCallback(
    (params: URLSearchParams, replace = false) => {
      const url = `${pathname}?${params.toString()}`;
      if (replace) router.replace(url);
      else router.push(url);
    },
    [pathname, router],
  );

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
  }, [searchParams, pushParams]);

  // Sync local states with URL parameters
  useEffect(() => {
    setLocalSearch(searchQuery);
    setLocalStatus(statusFilter);
  }, [searchQuery, statusFilter]);

  const [users, setUsers] = useState<UserRow[]>([]);
  const isInitialLoadRef = useRef(true);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: 25,
    total: 0,
    totalPages: 1,
  });
  const [error, setError] = useState("");

  // Edit state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    phoneCode: "91",
    gender: "",
    dateOfBirth: undefined as Date | undefined,
    age: "",
  });
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState("");
  const [confirmUser, setConfirmUser] = useState<UserRow | null>(null);

  const fetchUsers = useCallback(async () => {
    try {
      setError("");
      if (isInitialLoadRef.current) {
        setLoading(true);
        isInitialLoadRef.current = false;
      }
      const searchPart = searchQuery
        ? `&search=${encodeURIComponent(searchQuery)}`
        : "";
      const statusPart =
        statusFilter !== "all" ? `&status=${statusFilter}` : "";

      const res = await fetch(
        `/api/users?page=${page}&limit=${limit}${searchPart}${statusPart}`,
      );
      if (!res.ok) throw new Error("Failed to load users");
      const result = await res.json();
      setUsers(result.data);
      setPagination(result.pagination);
    } catch (err: any) {
      setError(err.message || "An error occurred while fetching users.");
    } finally {
      setLoading(false);
    }
  }, [page, limit, searchQuery, statusFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  useRealtime(["users"], () => {
    fetchUsers();
  });

  const handleApplyFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.set("search", localSearch.trim());
    params.set("status", localStatus);
    params.set("page", "1");
    pushParams(params);
  };

  const formatDOB = (dateStr: string | null, age: number | null) => {
    if (!dateStr) return age ? `${age}y` : "—";
    try {
      const formattedDate = new Date(dateStr).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });
      return age ? `${formattedDate} (${age}y)` : formattedDate;
    } catch {
      return age ? `${age}y` : "—";
    }
  };

  const hasFilters = !!searchQuery || statusFilter !== "all";

  const handleClearFilters = () => {
    setLocalSearch("");
    setLocalStatus("all");

    const params = new URLSearchParams(searchParams.toString());
    params.set("search", "");
    params.set("status", "all");
    params.set("page", "1");
    pushParams(params);
  };

  const handleOpenEdit = (user: UserRow) => {
    setEditingUser(user);
    let normalizedGender = "";
    if (user.gender) {
      const g = user.gender.toLowerCase();
      if (g === "male") normalizedGender = "Male";
      else if (g === "female") normalizedGender = "Female";
      else if (g === "other") normalizedGender = "Other";
    }
    const fullPhone = user.phone ? `+${user.phoneCode || "91"}${user.phone}` : "";
    setFormData({
      name: user.name,
      email: user.email || "",
      phone: fullPhone,
      phoneCode: user.phoneCode || "91",
      gender: normalizedGender,
      dateOfBirth: user.dateOfBirth ? new Date(user.dateOfBirth) : undefined,
      age: user.age?.toString() || "",
    });
    setFormError("");
    setModalOpen(true);
  };

  const handleToggleActive = (user: UserRow) => {
    setConfirmUser(user);
  };

  const handleConfirmToggleActive = async () => {
    if (!confirmUser) return;
    try {
      const res = await fetch(`/api/users/${confirmUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !confirmUser.isActive }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to toggle status");
      }

      toast.success(
        confirmUser.isActive
          ? "User deactivated successfully!"
          : "User activated successfully!",
      );
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || "Failed to change user status.");
    } finally {
      setConfirmUser(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFormLoading(true);
    setFormError("");

    const getPhoneNumberParts = (intlPhone: string) => {
      if (!intlPhone) return { phone: "", phoneCode: "" };
      const cleaned = intlPhone.replace(/\D/g, "");
      const code = "91";
      const number = cleaned.startsWith(code) ? cleaned.slice(code.length) : cleaned;
      return { phone: number, phoneCode: code };
    };

    const { phone: extractedPhone, phoneCode: extractedCode } = getPhoneNumberParts(formData.phone);

    try {
      const res = await fetch(`/api/users/${editingUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email || undefined,
          phone: extractedPhone || undefined,
          phoneCode: extractedCode || undefined,
          gender: formData.gender || null,
          dateOfBirth: formData.dateOfBirth
            ? formData.dateOfBirth.toISOString().split("T")[0]
            : null,
          age: formData.age ? parseInt(formData.age) || null : null,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to update user.");
      }

      toast.success("User updated successfully!");
      setModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      setFormError(err.message || "An error occurred.");
    } finally {
      setFormLoading(false);
    }
  };

  const rowActions = (user: UserRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${user.name}`}>
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onSelect={() => handleOpenEdit(user)}>
          <Pencil /> Edit details
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => handleToggleActive(user)}
          className={user.isActive ? "text-destructive focus:text-destructive" : ""}
        >
          {user.isActive ? <UserX /> : <UserCheck />}
          {user.isActive ? "Deactivate" : "Activate"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const statusBadges = (user: UserRow) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusBadge tone={user.isActive ? "success" : "neutral"}>
        {user.isActive ? "Active" : "Inactive"}
      </StatusBadge>
      <StatusBadge tone={user.isPhoneVerified ? "info" : "warning"}>
        {user.isPhoneVerified ? (
          <ShieldCheck className="size-3" />
        ) : (
          <ShieldAlert className="size-3" />
        )}
        {user.isPhoneVerified ? "Verified" : "Unverified"}
      </StatusBadge>
    </div>
  );

  return (
    <div className="w-full">
      <PageHeader
        icon={Users}
        title="Users"
        description={
          loading
            ? "View and manage registered users."
            : `${pagination.total} registered ${pagination.total === 1 ? "user" : "users"}`
        }
      />

      <Card className="mb-4 gap-0 p-3 sm:p-4">
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
          onSubmit={(e) => {
            e.preventDefault();
            handleApplyFilters();
          }}
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search users"
              placeholder="Search by name, email or phone…"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={localStatus} onValueChange={setLocalStatus}>
            <SelectTrigger className="w-full sm:w-44" aria-label="Filter by status">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active only</SelectItem>
              <SelectItem value="inactive">Inactive only</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex gap-2">
            {hasFilters && (
              <Button type="button" variant="ghost" onClick={handleClearFilters}>
                Clear
              </Button>
            )}
            <Button type="submit" className="flex-1 sm:flex-none">
              <Search /> Search
            </Button>
          </div>
        </form>
      </Card>

      {loading ? (
        <PageLoader rows={6} />
      ) : error ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : users.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title="No matching users"
            description="Try adjusting your search or status filter."
            action={
              hasFilters ? (
                <Button variant="outline" onClick={handleClearFilters}>
                  Clear filters
                </Button>
              ) : undefined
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
                  <TableHead className="px-4">User</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Gender</TableHead>
                  <TableHead>DOB / Age</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-12 pr-4 text-right">
                    <span className="sr-only">Actions</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id} className={user.isActive ? "" : "bg-muted/30"}>
                    <TableCell className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <UserAvatar user={user} />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{user.name}</p>
                          <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                            <Mail className="size-3 shrink-0" />
                            {user.email}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {user.phone ? (
                        <span className="flex items-center gap-1.5">
                          <Phone className="size-3.5 shrink-0" />
                          {user.phone}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {user.gender || "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDOB(user.dateOfBirth, user.age)}
                    </TableCell>
                    <TableCell>{statusBadges(user)}</TableCell>
                    <TableCell className="pr-4 text-right">{rowActions(user)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>

          {/* Mobile cards */}
          <div className="grid gap-3 md:hidden">
            {users.map((user) => (
              <Card key={user.id} className="gap-3 p-4">
                <div className="flex items-start gap-3">
                  <UserAvatar user={user} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{user.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                  </div>
                  {rowActions(user)}
                </div>
                {statusBadges(user)}
                <dl className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Phone</dt>
                    <dd className="font-medium">{user.phone || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Gender</dt>
                    <dd className="font-medium">{user.gender || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">DOB / Age</dt>
                    <dd className="font-medium">{formatDOB(user.dateOfBirth, user.age)}</dd>
                  </div>
                </dl>
              </Card>
            ))}
          </div>

          <TablePaginationFooter pagination={pagination} variant="bottom" />
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Edit user</DialogTitle>
            <DialogDescription>Update the details for {editingUser?.name}.</DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4">
            {formError && (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                required
                disabled={formLoading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email address</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
                disabled={formLoading}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">WhatsApp number</Label>
              <PhoneInput
                international
                defaultCountry="IN"
                countries={["IN"]}
                value={formData.phone}
                onChange={(val) => setFormData({ ...formData, phone: val || "" })}
                disabled={formLoading}
                className="h-9 rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50 [&_.PhoneInputCountry]:ml-3 [&_.PhoneInputCountrySelect]:cursor-pointer [&_input]:h-full [&_input]:w-full [&_input]:border-0 [&_input]:bg-transparent [&_input]:pl-2 [&_input]:text-sm [&_input]:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="gender">Gender</Label>
                <Select
                  value={formData.gender}
                  onValueChange={(val) => setFormData({ ...formData, gender: val })}
                  disabled={formLoading}
                >
                  <SelectTrigger id="gender" className="w-full">
                    <SelectValue placeholder="Select gender" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Male">Male</SelectItem>
                    <SelectItem value="Female">Female</SelectItem>
                    <SelectItem value="Other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="age">Age</Label>
                <Input
                  id="age"
                  type="text"
                  inputMode="numeric"
                  placeholder="e.g. 25"
                  value={formData.age}
                  onChange={(e) => {
                    setFormData({ ...formData, age: e.target.value });
                    if (e.target.value) {
                      const yr = new Date().getFullYear() - (parseInt(e.target.value) || 0);
                      setFormData((prev) => ({
                        ...prev,
                        dateOfBirth: new Date(yr, 0, 1),
                      }));
                    }
                  }}
                  disabled={formLoading}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="block">Date of birth</Label>
              <DatePicker
                value={formData.dateOfBirth}
                onChange={(date: Date | undefined) => {
                  setFormData({
                    ...formData,
                    dateOfBirth: date,
                    age: date
                      ? (new Date().getFullYear() - date.getFullYear()).toString()
                      : "",
                  });
                }}
                disabled={formLoading}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalOpen(false)}
                disabled={formLoading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={formLoading}>
                {formLoading && <Loader2 className="animate-spin" />}
                Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!confirmUser}
        onOpenChange={(open) => !open && setConfirmUser(null)}
        tone={confirmUser?.isActive ? "warning" : "default"}
        icon={confirmUser?.isActive ? UserX : UserCheck}
        title={confirmUser?.isActive ? "Deactivate this user?" : "Activate this user?"}
        description={
          <>
            {confirmUser?.isActive ? "Deactivate" : "Activate"} the account for{" "}
            <strong className="text-foreground">{confirmUser?.name}</strong>?
          </>
        }
        confirmLabel={confirmUser?.isActive ? "Deactivate" : "Activate"}
        onConfirm={handleConfirmToggleActive}
      />
    </div>
  );
}

export default function UsersPage() {
  return (
    <Suspense fallback={<PageLoader rows={6} />}>
      <UsersPageContent />
    </Suspense>
  );
}
