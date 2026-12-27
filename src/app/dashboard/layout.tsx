"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useRealtimeLogout } from "@/hooks/useRealtimeLogout";
import { useRealtime } from "@/hooks/useRealtime";
import {
  LayoutDashboard,
  Music,
  UserCheck,
  UserPlus,
  Contact,
  LogOut,
  TrendingUp,
  Images,
  Camera,
  Users,
  MessageSquare,
  MapPin,
  Settings,
  Grid,
  Sliders,
  Calendar,
  ClipboardList,
  Star,
  AlertCircle,
  Bell,
  Megaphone,
  HelpCircle,
  Volume2,
  ChevronsUpDown,
  UserCircle,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { ConfirmDialog } from "@/components/dashboard/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";

const ADMIN_MENU_SECTIONS = [
  {
    title: "Operations",
    items: [
      { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
      {
        name: "Bookings Queue",
        href: "/dashboard/bookings",
        icon: ClipboardList,
      },
      {
        name: "Offering Inquiries",
        href: "/dashboard/offering-inquiries",
        icon: HelpCircle,
      },
      {
        name: "Interested Pending Leads",
        href: "/dashboard/bookings/abandoned",
        icon: AlertCircle,
      },
      { name: "Announce Slots", href: "/dashboard/slots", icon: Calendar },
    ],
  },
  {
    title: "Bhajan Jamming",
    items: [
      { name: "Jammings", href: "/dashboard/jamming", icon: Music },
      { name: "Participants", href: "/dashboard/jamming/participants", icon: UserCheck },
      { name: "Jamming Leads", href: "/dashboard/jamming/leads", icon: UserPlus },
    ],
  },
  {
    title: "Offerings Config",
    items: [
      { name: "Offerings", href: "/dashboard/offerings", icon: Grid },
      { name: "Form Builder", href: "/dashboard/form-builder", icon: Sliders },
      { name: "Locations", href: "/dashboard/locations", icon: MapPin },
      { name: "Feedbacks & Reviews", href: "/dashboard/feedbacks", icon: Star },
    ],
  },
  {
    title: "Website Content",
    items: [
      { name: "About Slides", href: "/dashboard/about-slides", icon: Images },
      { name: "Metrics", href: "/dashboard/metrics", icon: TrendingUp },
      { name: "Gallery", href: "/dashboard/gallery", icon: Camera },
      { name: "Contacts", href: "/dashboard/contacts", icon: Contact },
      { name: "Queries", href: "/dashboard/queries", icon: MessageSquare },
      { name: "Events & Updates", href: "/dashboard/events", icon: Bell },
      { name: "Marquee Announcements", href: "/dashboard/marquees", icon: Volume2 },
    ],
  },
  {
    title: "Communication",
    items: [
      {
        name: "Manual Broadcast",
        href: "/dashboard/communication/manual",
        icon: MessageSquare,
      },
      {
        name: "Scheduled Messages",
        href: "/dashboard/communication/scheduled",
        icon: Calendar,
      },
      {
        name: "Campaigns",
        href: "/dashboard/campaigns",
        icon: Megaphone,
      },
    ],
  },
  {
    title: "Access Control",
    items: [
      { name: "Users", href: "/dashboard/users", icon: Users },
      { name: "Settings", href: "/dashboard/settings", icon: Settings },
    ],
  },
];

const USER_MENU_ITEMS = [
  { name: "Overview", href: "/dashboard", icon: LayoutDashboard },
  { name: "My Bookings", href: "/dashboard/my-bookings", icon: ClipboardList },
];

type NavItem = {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
};

const ALL_NAV_ITEMS: NavItem[] = [
  ...ADMIN_MENU_SECTIONS.flatMap((s) => s.items),
  ...USER_MENU_ITEMS,
  { name: "Profile", href: "/dashboard/profile", icon: UserCircle },
];

/** The most specific nav href that matches the path wins, so
 *  /bookings/abandoned highlights its own entry, not "Bookings Queue". */
function activeHrefFor(pathname: string) {
  let best = "";
  for (const item of ALL_NAV_ITEMS) {
    const match =
      item.href === "/dashboard"
        ? pathname === "/dashboard"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (match && item.href.length > best.length) best = item.href;
  }
  return best;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function useBreadcrumbs() {
  const pathname = usePathname();
  return useMemo(() => {
    const segments = pathname.split("/").filter(Boolean); // ["dashboard", ...]
    const crumbs: { label: string; href: string }[] = [];
    let acc = "";
    segments.forEach((seg, i) => {
      acc += `/${seg}`;
      if (i === 0) return; // "dashboard" is the home crumb
      const nav = ALL_NAV_ITEMS.find((n) => n.href === acc);
      let label = nav?.name;
      if (!label) {
        if (UUID_RE.test(seg)) label = "Details";
        else
          label = seg
            .replace(/-/g, " ")
            .replace(/\b\w/g, (c) => c.toUpperCase());
      }
      crumbs.push({ label, href: acc });
    });
    return crumbs;
  }, [pathname]);
}

function AppSidebar({
  onSignOutClick,
  role,
  sessionLoading,
  profileName,
  profileEmail,
  profileImage,
  signedIn,
}: {
  onSignOutClick: () => void;
  role?: string;
  sessionLoading?: boolean;
  profileName: string;
  profileEmail: string;
  profileImage: string | null;
  signedIn: boolean;
}) {
  const pathname = usePathname();
  const { state, setOpenMobile, isMobile } = useSidebar();
  const [slides, setSlides] = useState<{ imageUrl: string }[]>([]);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);

  const fetchAvatarSlides = useCallback(async () => {
    try {
      const res = await fetch("/api/about-slides");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setSlides(data.map((item: any) => ({ imageUrl: item.imageUrl })));
        }
      }
    } catch (err) {
      console.error("Failed to fetch sidebar avatar slides:", err);
    }
  }, []);

  useEffect(() => {
    fetchAvatarSlides();
  }, [fetchAvatarSlides]);

  useRealtime(["about_slides"], () => {
    fetchAvatarSlides();
  });

  useEffect(() => {
    if (slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [slides]);

  const currentAvatarUrl =
    slides[currentSlideIndex]?.imageUrl || "/images/sck-lifeskills.jpeg";

  const isExpanded = state === "expanded";
  const activeHref = activeHrefFor(pathname);

  const renderItems = (items: NavItem[]) => (
    <SidebarMenu>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              asChild
              isActive={item.href === activeHref}
              tooltip={item.name}
              className="h-8 text-[13px] text-white/70 hover:bg-white/10 hover:text-white data-[active=true]:bg-[#b86a16] data-[active=true]:font-medium data-[active=true]:text-white"
            >
              <Link href={item.href} onClick={() => setOpenMobile(false)}>
                <Icon className="size-4" />
                <span>{item.name}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );

  return (
    <Sidebar collapsible="icon" className="border-r-0">
      <SidebarHeader className="h-14 justify-center border-b border-white/10 px-3 group-data-[collapsible=icon]:px-2">
        <div className="flex cursor-default select-none items-center gap-3 overflow-hidden">
          <img
            src={currentAvatarUrl}
            alt="Sharath Chandra Kancherla"
            className="size-8 shrink-0 rounded-lg border border-white/10 object-cover"
            onError={(e) => {
              e.currentTarget.src = "/images/sck-lifeskills.jpeg";
            }}
          />
          {isExpanded && (
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-sm font-semibold text-white">
                Sharath Kancherla
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#e8962e]">
                {role === "ADMIN" ? "Admin Panel" : "User Panel"}
              </span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="sidebar-scroll gap-0 py-1">
        {sessionLoading ? (
          <div className="space-y-3 px-4 py-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-8 animate-pulse rounded-md bg-white/10"
              />
            ))}
          </div>
        ) : role === "ADMIN" ? (
          ADMIN_MENU_SECTIONS.map((section) => (
            <SidebarGroup key={section.title} className="px-2 py-0.5 group-data-[collapsible=icon]:mt-1 group-data-[collapsible=icon]:border-t group-data-[collapsible=icon]:border-white/10 group-data-[collapsible=icon]:pt-1.5 group-data-[collapsible=icon]:first:mt-0 group-data-[collapsible=icon]:first:border-t-0">
              <SidebarGroupLabel className="h-7 text-[10px] font-semibold uppercase tracking-wider text-white/40 group-data-[collapsible=icon]:hidden">
                {section.title}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                {renderItems(section.items)}
              </SidebarGroupContent>
            </SidebarGroup>
          ))
        ) : (
          <SidebarGroup>
            <SidebarGroupContent>
              {renderItems(USER_MENU_ITEMS)}
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-white/10 p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            {signedIn ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuButton
                    size="lg"
                    tooltip={profileName}
                    className="text-white/90 hover:bg-white/10 hover:text-white data-[state=open]:bg-white/10 data-[state=open]:text-white"
                  >
                    <Avatar className="size-8 rounded-lg">
                      {profileImage && <AvatarImage src={profileImage} alt={profileName} />}
                      <AvatarFallback className="rounded-lg bg-[#b86a16] text-xs font-semibold text-white">
                        {profileName?.[0]?.toUpperCase() || "U"}
                      </AvatarFallback>
                    </Avatar>
                    <div className="grid flex-1 text-left leading-tight">
                      <span className="truncate text-[13px] font-semibold">{profileName}</span>
                      <span className="truncate text-[11px] text-white/50">{profileEmail}</span>
                    </div>
                    <ChevronsUpDown className="ml-auto size-4 text-white/50" />
                  </SidebarMenuButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  side={isMobile ? "bottom" : "right"}
                  align="end"
                  sideOffset={8}
                  className="w-56"
                >
                  <DropdownMenuLabel className="font-normal">
                    <p className="truncate text-sm font-semibold">{profileName}</p>
                    <p className="truncate text-xs text-muted-foreground">{profileEmail}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link
                      href="/dashboard/profile"
                      className="cursor-pointer"
                      onClick={() => setOpenMobile(false)}
                    >
                      <UserCircle /> Profile
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="cursor-pointer text-destructive focus:text-destructive"
                    onSelect={onSignOutClick}
                  >
                    <LogOut /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="h-12 animate-pulse rounded-md bg-white/10" />
            )}
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

function MemberHeader({
  profileName,
  profileEmail,
  profileImage,
  onSignOutClick,
}: {
  profileName: string;
  profileEmail: string;
  profileImage: string | null;
  onSignOutClick: () => void;
}) {
  const pathname = usePathname();
  const activeHref = activeHrefFor(pathname);

  return (
    <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5">
          <img
            src="/images/sck-lifeskills.jpeg"
            alt="Sharath Chandra Kancherla"
            className="size-8 shrink-0 rounded-lg object-cover"
          />
          <span className="hidden truncate font-display text-base font-bold text-[#1c1f4a] sm:block">
            Sharath Kancherla
          </span>
        </Link>

        <nav aria-label="Dashboard" className="ml-2 flex items-center gap-1 sm:ml-6">
          {USER_MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.href === activeHref;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#1c1f4a] text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-[#1c1f4a]"
                }`}
              >
                <Icon className="size-4" />
                {item.name}
              </Link>
            );
          })}
        </nav>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="ml-auto flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-2 py-1.5 text-left shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <Avatar className="size-7">
                {profileImage && <AvatarImage src={profileImage} alt={profileName} />}
                <AvatarFallback className="bg-[#b86a16] text-xs font-semibold text-white">
                  {profileName?.[0]?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <span className="hidden max-w-[160px] flex-col leading-tight md:flex">
                <span className="truncate text-xs font-semibold text-foreground">{profileName}</span>
                <span className="truncate text-[10px] text-muted-foreground">{profileEmail}</span>
              </span>
              <ChevronsUpDown className="hidden size-3.5 text-muted-foreground md:block" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="truncate text-sm font-semibold">{profileName}</p>
              <p className="truncate text-xs text-muted-foreground">{profileEmail}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/dashboard/profile" className="cursor-pointer">
                <UserCircle /> Profile
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="cursor-pointer text-destructive focus:text-destructive"
              onSelect={onSignOutClick}
            >
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: session, status } = useSession();
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false);
  const [profileName, setProfileName] = useState(session?.user?.name || "User");
  const [profileEmail, setProfileEmail] = useState(session?.user?.email || "");
  const [profileImage, setProfileImage] = useState<string | null>(null);
  const crumbs = useBreadcrumbs();

  // Scope the admin theme to the dashboard (and its portalled dialogs/menus).
  useEffect(() => {
    document.body.classList.add("admin-theme");
    return () => document.body.classList.remove("admin-theme");
  }, []);

  const fetchProfile = React.useCallback(async () => {
    try {
      const res = await fetch("/api/profile");
      if (res.ok) {
        const data = await res.json();
        setProfileName(data.name || "User");
        setProfileEmail(data.email || "");
        setProfileImage(data.image || null);
      }
    } catch (err) {
      console.error("Failed to fetch profile in layout:", err);
    }
  }, []);

  useEffect(() => {
    if (session?.user) {
      setProfileName(session.user.name || "User");
      setProfileEmail(session.user.email || "");
    }
  }, [session]);

  useEffect(() => {
    if (status === "authenticated") {
      fetchProfile();
    }
  }, [status, fetchProfile]);

  useRealtime(["users"], () => {
    if (status === "authenticated") {
      fetchProfile();
    }
  });

  useRealtimeLogout();

  // Remember the last role so a reload shows the right layout straight away
  // instead of flashing the admin sidebar to members while the session loads.
  const [roleHint, setRoleHint] = useState<string | null>(null);
  useEffect(() => {
    setRoleHint(window.localStorage.getItem("dash-role"));
  }, []);
  useEffect(() => {
    if (status === "authenticated" && session?.user) {
      window.localStorage.setItem(
        "dash-role",
        session.user.role === "ADMIN" ? "ADMIN" : "USER",
      );
    }
  }, [status, session]);

  const effectiveRole =
    status === "authenticated" && session?.user
      ? session.user.role === "ADMIN"
        ? "ADMIN"
        : "USER"
      : status === "loading"
        ? roleHint
        : null;
  const isMember = effectiveRole === "USER";
  const roleUnknown = status === "loading" && !effectiveRole;

  const signOutDialog = (
    <ConfirmDialog
      open={logoutDialogOpen}
      onOpenChange={setLogoutDialogOpen}
      tone="destructive"
      icon={LogOut}
      title="Sign out?"
      description="You will need to sign in again to access the dashboard."
      confirmLabel="Sign out"
      onConfirm={() => {
        setLogoutDialogOpen(false);
        toast.success("Successfully logged out!");
        setTimeout(async () => {
          await signOut({ callbackUrl: "/" });
        }, 800);
      }}
    />
  );

  // Role not known yet (first visit, session still loading): neutral skeleton.
  if (roleUnknown) {
    return (
      <div className="flex min-h-svh flex-col bg-background" aria-busy="true">
        <div className="h-14 border-b" />
        <div className="space-y-4 p-4 sm:p-6">
          <div className="h-7 w-48 animate-pulse rounded-md bg-muted" />
          <div className="h-40 animate-pulse rounded-xl bg-muted/60" />
        </div>
      </div>
    );
  }

  // Members only have two pages, so they get a top bar instead of a sidebar.
  if (isMember) {
    return (
      <div className="flex min-h-svh flex-col bg-background">
        <MemberHeader
          profileName={profileName}
          profileEmail={profileEmail}
          profileImage={profileImage}
          onSignOutClick={() => setLogoutDialogOpen(true)}
        />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          {children}
        </main>
        {signOutDialog}
      </div>
    );
  }

  return (
    <SidebarProvider>
      <AppSidebar
        onSignOutClick={() => setLogoutDialogOpen(true)}
        role={session?.user?.role}
        sessionLoading={status === "loading" && !session}
        profileName={profileName}
        profileEmail={profileEmail}
        profileImage={profileImage}
        signedIn={status === "authenticated" && !!session?.user}
      />

      <SidebarInset className="min-w-0 bg-background">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur sm:px-5">
          <SidebarTrigger className="-ml-1" />
          <Separator
            orientation="vertical"
            className="mr-1 hidden h-4 sm:block"
          />
          <Breadcrumb className="hidden min-w-0 sm:block">
            <BreadcrumbList className="flex-nowrap">
              <BreadcrumbItem>
                {crumbs.length === 0 ? (
                  <BreadcrumbPage>Overview</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink asChild>
                    <Link href="/dashboard">Dashboard</Link>
                  </BreadcrumbLink>
                )}
              </BreadcrumbItem>
              {crumbs.map((crumb, i) => (
                <React.Fragment key={crumb.href}>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem className="min-w-0">
                    {i === crumbs.length - 1 ? (
                      <BreadcrumbPage className="truncate">
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink asChild>
                        <Link href={crumb.href}>{crumb.label}</Link>
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                </React.Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
          <span className="truncate text-sm font-medium sm:hidden">
            {crumbs[crumbs.length - 1]?.label ?? "Overview"}
          </span>

          {status === "authenticated" && session?.user && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ml-auto flex cursor-pointer items-center gap-2 rounded-lg border bg-card px-2 py-1.5 text-left shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <Avatar className="size-7">
                    {profileImage && (
                      <AvatarImage src={profileImage} alt={profileName} />
                    )}
                    <AvatarFallback className="bg-[#b86a16] text-xs font-semibold text-white">
                      {profileName?.[0]?.toUpperCase() || "U"}
                    </AvatarFallback>
                  </Avatar>
                  <span className="hidden max-w-[160px] flex-col leading-tight md:flex">
                    <span className="truncate text-xs font-semibold text-foreground">
                      {profileName}
                    </span>
                    <span className="truncate text-[10px] text-muted-foreground">
                      {profileEmail}
                    </span>
                  </span>
                  <ChevronsUpDown className="hidden size-3.5 text-muted-foreground md:block" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-semibold">
                    {profileName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {profileEmail}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/profile" className="cursor-pointer">
                    <UserCircle /> Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-destructive focus:text-destructive"
                  onSelect={() => setLogoutDialogOpen(true)}
                >
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </header>

        <main className="flex-1 p-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </SidebarInset>

      {signOutDialog}
    </SidebarProvider>
  );
}
