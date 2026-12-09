"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { format } from "date-fns";
import { useRealtime } from "@/hooks/useRealtime";
import {
  Loader2,
  User,
  Mail,
  Phone,
  Lock,
  Eye,
  EyeOff,
  Save,
  Venus,
  Mars,
  AlertCircle,
  Camera,
  Trash2,
} from "lucide-react";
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
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PageHeader } from "@/components/dashboard/page-header";
import { PageLoader } from "@/components/dashboard/page-loader";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CircularCropDialog } from "@/components/dashboard/circular-crop-dialog";

export default function ProfilePage() {
  const { data: session, update } = useSession();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState<Date | undefined>();
  const [age, setAge] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [image, setImage] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [photoToDelete, setPhotoToDelete] = useState(false);
  const [photoMenuOpen, setPhotoMenuOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);

  // Cropping states
  const [cropOpen, setCropOpen] = useState(false);
  const [imageSrc, setImageSrc] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        setName(data.name || "");
        setEmail(data.email || "");
        setPhone(data.phone || "");
        setGender(data.gender || "");
        setAge(data.age?.toString() || "");
        setImage(data.image || null);
        if (data.dateOfBirth) setDateOfBirth(new Date(data.dateOfBirth));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  useRealtime(["users"], () => {
    fetchProfile();
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error("Image size must be less than 5MB");
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        setImageSrc(event.target?.result as string);
        setCropOpen(true);
        setPhotoMenuOpen(false);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCropComplete = async (croppedFile: File) => {
    setSavingPersonal(true);
    const formData = new FormData();
    formData.append("file", croppedFile);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to upload profile photo.");
        return;
      }

      toast.success("Profile photo updated successfully!");
      setImage(data.image || null);
      setSelectedFile(null);
      setPreviewUrl(null);
      setPhotoToDelete(false);
      await update({ name: data.name });
    } catch {
      toast.error("Failed to upload profile photo.");
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleRemovePhoto = async () => {
    setSavingPersonal(true);
    const formData = new FormData();
    formData.append("deletePhoto", "true");

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to remove profile photo.");
        return;
      }

      toast.success("Profile photo removed successfully!");
      setImage(null);
      setSelectedFile(null);
      setPreviewUrl(null);
      setPhotoToDelete(false);
      setPhotoMenuOpen(false);
      setRemoveOpen(false);
      await update({ name: data.name });
    } catch {
      toast.error("Failed to remove profile photo.");
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleSavePersonal = async () => {
    setSavingPersonal(true);

    const formData = new FormData();
    formData.append("name", name);
    formData.append("gender", gender);
    if (dateOfBirth) {
      formData.append("dateOfBirth", format(dateOfBirth, "yyyy-MM-dd"));
    }
    if (age) {
      formData.append("age", age);
    }

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to update personal details.");
        return;
      }

      toast.success("Personal details updated successfully!");
      await update({ name: data.name });
    } catch {
      toast.error("Failed to update personal details.");
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleSavePassword = async () => {
    if (!currentPassword) {
      toast.error("Current password is required.");
      return;
    }
    if (!newPassword) {
      toast.error("New password is required.");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast.error("New password and confirm password do not match.");
      return;
    }

    setSavingPassword(true);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || "Failed to update password.");
        return;
      }

      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch {
      toast.error("Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return <PageLoader rows={4} />;
  }

  const initials = (name || "U").trim().slice(0, 2).toUpperCase();
  const photo = previewUrl || image;

  return (
    <div className="w-full">
      <PageHeader
        icon={User}
        title="Profile"
        description="Manage your personal details and password."
      />

      <input
        id="profileUpload"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* ---------- Summary ---------- */}
        <Card className="lg:sticky lg:top-20">
          <CardContent className="flex flex-col items-center gap-4 text-center">
            <button
              type="button"
              onClick={() => setPhotoMenuOpen(true)}
              className="group relative rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              aria-label="Change profile photo"
            >
              <Avatar className="size-28 border-4 border-background shadow-md ring-1 ring-border">
                {photo && <AvatarImage src={photo} alt="Profile" />}
                <AvatarFallback className="bg-primary/10 text-3xl font-semibold text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera className="size-6" />
              </span>
              <span className="absolute bottom-1 right-1 flex size-8 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow">
                <Camera className="size-4" />
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <h2 className="truncate text-lg font-semibold">{name || "User"}</h2>
            </div>

            <Separator />

            <dl className="w-full space-y-3 text-left text-sm">
              <div className="flex items-center gap-3">
                <Mail className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">Email</dt>
                  <dd className="truncate font-medium">{email || "—"}</dd>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="size-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <dt className="text-xs text-muted-foreground">WhatsApp</dt>
                  <dd className="truncate font-medium">{phone || "—"}</dd>
                </div>
              </div>
            </dl>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => setPhotoMenuOpen(true)}
            >
              <Camera /> Change photo
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* ---------- Personal information ---------- */}
          <Card>
            <CardHeader>
              <CardTitle>Personal information</CardTitle>
              <CardDescription>
                This is how your name and details appear in the dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="pf-name">Full name</Label>
                  <Input
                    id="pf-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pf-email">Email</Label>
                  <Input id="pf-email" value={email} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pf-phone">WhatsApp number</Label>
                  <Input id="pf-phone" value={phone} disabled />
                </div>

                <div className="space-y-1.5">
                  <Label>Gender</Label>
                  <Select value={gender} onValueChange={setGender}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select gender" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Male">
                        <span className="flex items-center gap-2">
                          <Mars className="size-3.5" /> Male
                        </span>
                      </SelectItem>
                      <SelectItem value="Female">
                        <span className="flex items-center gap-2">
                          <Venus className="size-3.5" /> Female
                        </span>
                      </SelectItem>
                      <SelectItem value="Other">Other</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Date of birth</Label>
                  <DatePicker
                    value={dateOfBirth}
                    onChange={(d) => {
                      setDateOfBirth(d);
                      if (d) {
                        const calculated = new Date().getFullYear() - d.getFullYear();
                        setAge(calculated.toString());
                      }
                    }}
                    disabledDates={(d) => d > new Date()}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pf-age">Age</Label>
                  <Input
                    id="pf-age"
                    type="text"
                    inputMode="numeric"
                    placeholder="Enter age"
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value);
                      if (e.target.value) {
                        const yr = new Date().getFullYear() - parseInt(e.target.value);
                        setDateOfBirth(new Date(yr, 0, 1));
                      }
                    }}
                  />
                  {age && (
                    <p className="text-xs text-muted-foreground">
                      A date of birth sets the age automatically. Entering an age only estimates
                      the date of birth.
                    </p>
                  )}
                </div>
              </div>

              {session?.user?.role !== "ADMIN" && (
                <Alert>
                  <AlertCircle />
                  <AlertDescription>
                    Email and WhatsApp number can&apos;t be edited here. To change your login or
                    notification number, please{" "}
                    <a href="/contact" className="font-medium text-[#b86a16] hover:underline">
                      contact admin
                    </a>
                    .
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
            <CardFooter className="justify-end border-t pt-6">
              <Button onClick={handleSavePersonal} disabled={savingPersonal}>
                {savingPersonal ? <Loader2 className="animate-spin" /> : <Save />}
                Save changes
              </Button>
            </CardFooter>
          </Card>

          {/* ---------- Password ---------- */}
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
              <CardDescription>Use at least 6 characters.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <PasswordField
                    id="pf-current"
                    label="Current password"
                    placeholder="Enter current password"
                    value={currentPassword}
                    onChange={setCurrentPassword}
                    show={showCurrent}
                    onToggle={() => setShowCurrent(!showCurrent)}
                  />
                </div>
                <PasswordField
                  id="pf-new"
                  label="New password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={setNewPassword}
                  show={showNew}
                  onToggle={() => setShowNew(!showNew)}
                />
                <PasswordField
                  id="pf-confirm"
                  label="Confirm new password"
                  placeholder="Confirm new password"
                  value={confirmNewPassword}
                  onChange={setConfirmNewPassword}
                  show={showConfirm}
                  onToggle={() => setShowConfirm(!showConfirm)}
                />
              </div>
            </CardContent>
            <CardFooter className="justify-end border-t pt-6">
              <Button onClick={handleSavePassword} disabled={savingPassword}>
                {savingPassword ? <Loader2 className="animate-spin" /> : <Lock />}
                Update password
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>

      <Dialog open={photoMenuOpen} onOpenChange={setPhotoMenuOpen}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Profile photo</DialogTitle>
            <DialogDescription>
              Upload a new profile photo or remove your current one.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col items-center gap-5 py-2">
            <Avatar className="size-28 ring-1 ring-border">
              {photo && <AvatarImage src={photo} alt="Profile" />}
              <AvatarFallback className="bg-primary/10 text-3xl font-semibold text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>

            <div className="grid w-full gap-2">
              <Button
                type="button"
                onClick={() => document.getElementById("profileUpload")?.click()}
              >
                <Camera /> Upload photo
              </Button>
              {photo && (
                <Button
                  type="button"
                  variant="outline"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setRemoveOpen(true)}
                >
                  <Trash2 /> Remove photo
                </Button>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={removeOpen}
        onOpenChange={setRemoveOpen}
        tone="destructive"
        title="Remove profile photo?"
        description="Your photo will be deleted and your initials will be shown instead."
        confirmLabel="Remove"
        onConfirm={handleRemovePhoto}
      />

      <CircularCropDialog
        open={cropOpen}
        onClose={() => {
          setCropOpen(false);
          setImageSrc(null);
          const fileInput = document.getElementById("profileUpload") as HTMLInputElement;
          if (fileInput) fileInput.value = "";
        }}
        imageSrc={imageSrc}
        onCropComplete={handleCropComplete}
      />
    </div>
  );
}

function PasswordField({
  id,
  label,
  placeholder,
  value,
  onChange,
  show,
  onToggle,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  show: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={show ? "text" : "password"}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pr-10"
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={show ? "Hide password" : "Show password"}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
          tabIndex={-1}
        >
          {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </div>
  );
}
