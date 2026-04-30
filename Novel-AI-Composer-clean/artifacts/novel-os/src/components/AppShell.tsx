import { Link, useLocation } from "wouter";
import { useState } from "react";
import { useAuth } from "@workspace/replit-auth-web";
import { useTheme } from "next-themes";
import { useQueryClient } from "@tanstack/react-query";
import * as api from "@workspace/api-client-react";
import {
  LayoutDashboard,
  BookOpenText,
  Users,
  Sparkles,
  Inbox,
  Globe,
  MapPin,
  Calendar,
  Network,
  FileText,
  Palette,
  ShieldAlert,
  Rocket,
  Database,
  Hammer,
  Library,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Camera,
  LogOut,
  Settings as SettingsIcon,
  Home,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useGetProject } from "@/lib/queries";
import { toast } from "sonner";
import { VoiceBubble } from "@/components/VoiceBubble";

interface AppShellProps {
  projectId: number;
  children: React.ReactNode;
}

const NAV: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/bible", label: "Story Bible", icon: BookOpenText },
  { href: "/characters", label: "Characters", icon: Users },
  { href: "/unique-characters", label: "Unique Characters", icon: Sparkles },
  { href: "/world", label: "World", icon: Globe },
  { href: "/locations", label: "Locations", icon: MapPin },
  { href: "/timeline", label: "Timeline", icon: Calendar },
  { href: "/plot", label: "Plot", icon: Network },
  { href: "/info-dump", label: "Information dump", icon: Inbox },
  { href: "/chapters", label: "Chapters", icon: FileText },
  { href: "/workshop", label: "Workshop", icon: Hammer },
  { href: "/style", label: "Style", icon: Palette },
  { href: "/continuity", label: "Continuity", icon: ShieldAlert },
  { href: "/final", label: "Final", icon: Rocket },
  { href: "/data", label: "Data", icon: Database },
  { href: "/account", label: "Account", icon: SettingsIcon },
];

const TOP_LINKS: Array<{ href: string; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { href: "/series", label: "Series", icon: Library },
];

// ROYGBIV: red, orange, yellow, green, light blue, dark blue, purple — cycles
const RAINBOW = [
  "text-red-500",
  "text-orange-500",
  "text-yellow-500",
  "text-green-500",
  "text-sky-400",
  "text-blue-600",
  "text-purple-500",
] as const;
const PROJECTS_COLOR = RAINBOW[0]; // "Projects" = red
// NAV items start at orange (Dashboard) and continue cycling
const navColor = (index: number) => RAINBOW[(index + 1) % RAINBOW.length];

export function AppShell({ projectId, children }: AppShellProps) {
  const [location] = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const { user, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const queryClient = useQueryClient();
  const { data: project } = useGetProject(projectId);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [snapshotLabel, setSnapshotLabel] = useState("");
  const [snapshotNotes, setSnapshotNotes] = useState("");

  const createSnapshot = api.useCreateSnapshot();

  const onCreateSnapshot = () => {
    if (!snapshotLabel.trim()) {
      toast.error("Snapshot label required");
      return;
    }
    createSnapshot.mutate(
      { id: projectId, data: { label: snapshotLabel, notes: snapshotNotes || undefined } },
      {
        onSuccess: () => {
          toast.success("Snapshot created");
          setSnapshotOpen(false);
          setSnapshotLabel("");
          setSnapshotNotes("");
          queryClient.invalidateQueries({ queryKey: api.getListSnapshotsQueryKey(projectId) });
        },
        onError: (err) => toast.error((err as Error).message ?? "Failed to create snapshot"),
      },
    );
  };

  const projectBase = `/projects/${projectId}`;
  const isActive = (href: string) => location === href || location.startsWith(href + "/");

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <aside
        className={cn(
          "border-r border-sidebar-border bg-sidebar flex flex-col transition-[width] duration-200",
          collapsed ? "w-14" : "w-60",
        )}
        data-testid="app-sidebar"
      >
        <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-3">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2 font-serif text-lg">
              <BookOpenText className="h-5 w-5 text-primary" />
              <span>Novel OS</span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setCollapsed((v) => !v)}
            data-testid="button-toggle-sidebar"
            className="ml-auto h-8 w-8"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          <Link
            href="/"
            className={cn(
              "flex items-center gap-3 rounded-md mx-2 px-2 py-2 text-sm hover:bg-sidebar-accent/60 transition-colors font-medium",
              PROJECTS_COLOR,
            )}
            data-testid="link-projects"
          >
            <Home className={cn("h-4 w-4 shrink-0", PROJECTS_COLOR)} />
            {!collapsed && <span>Projects</span>}
          </Link>
          {TOP_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md mx-2 px-2 py-2 text-sm hover:bg-sidebar-accent/60 transition-colors font-medium text-pink-400",
                )}
                data-testid={`link-top-${item.href.replace("/", "")}`}
              >
                <Icon className="h-4 w-4 shrink-0 text-pink-400" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
          <div className="my-2 mx-3 h-px bg-sidebar-border" />
          {NAV.map((item, idx) => {
            const Icon = item.icon;
            const href = projectBase + item.href;
            const active = isActive(href);
            const color = navColor(idx);
            return (
              <Link
                key={item.href}
                href={href}
                className={cn(
                  "flex items-center gap-3 rounded-md mx-2 px-2 py-2 text-sm transition-colors font-medium",
                  color,
                  active
                    ? "bg-sidebar-accent"
                    : "hover:bg-sidebar-accent/60",
                )}
                data-testid={`link-nav-${item.href.replace("/", "")}`}
              >
                <Icon className={cn("h-4 w-4 shrink-0", color)} />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </aside>

      <div className="flex flex-1 flex-col min-w-0">
        <header className="flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4">
          <div className="flex flex-col min-w-0">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">Project</span>
            <span className="font-medium truncate" data-testid="text-project-title">
              {project?.title ?? "Loading..."}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`${projectBase}/final`}>
              <Button variant="default" size="sm" data-testid="button-final">
                <Rocket className="h-4 w-4 mr-1" />
                Final
              </Button>
            </Link>
            <Dialog open={snapshotOpen} onOpenChange={setSnapshotOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm" data-testid="button-snapshot">
                  <Camera className="h-4 w-4 mr-1" />
                  Snapshot
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create snapshot</DialogTitle>
                  <DialogDescription>
                    Save a restorable snapshot of the current project state.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                  <div className="space-y-1">
                    <Label htmlFor="snapshot-label">Label</Label>
                    <Input
                      id="snapshot-label"
                      value={snapshotLabel}
                      onChange={(e) => setSnapshotLabel(e.target.value)}
                      placeholder="Pre-final v1"
                      data-testid="input-snapshot-label"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="snapshot-notes">Notes</Label>
                    <Textarea
                      id="snapshot-notes"
                      value={snapshotNotes}
                      onChange={(e) => setSnapshotNotes(e.target.value)}
                      placeholder="Optional"
                      data-testid="input-snapshot-notes"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button
                    onClick={onCreateSnapshot}
                    disabled={createSnapshot.isPending}
                    data-testid="button-create-snapshot"
                  >
                    {createSnapshot.isPending ? "Saving..." : "Create"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
              data-testid="button-theme-toggle"
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" data-testid="button-user-menu">
                  <SettingsIcon className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {user && (
                  <>
                    <DropdownMenuLabel className="font-normal">
                      <div className="text-sm">{user.email ?? ([user.firstName, user.lastName].filter(Boolean).join(" ") || "Signed in")}</div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onClick={logout} data-testid="menuitem-logout">
                  <LogOut className="h-4 w-4 mr-2" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-6 min-w-0">{children}</main>
      </div>
      <VoiceBubble />
    </div>
  );
}
