"use client";

// Dashboard shell (visual design upgrade):
// - Tablet/desktop sidebar: gradient logo, icon + label nav, gradient active
//   pill, collapsible to an icon rail (toggle at the bottom).
// - Mobile: bottom tab bar (fixed, blurred, safe-area aware) instead of a drawer.
// - Main content gets framer-motion fade/slide transitions between tabs,
//   disabled under prefers-reduced-motion.
// Layout contract unchanged: min-h-screen flex column; footer sticks via mt-auto.

import { type ReactNode } from "react";
import { useSession, signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bot,
  Inbox,
  LayoutDashboard,
  Link2,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BrandLogo } from "@/components/app/brand-logo";
import { AppFooter } from "@/components/app/footer";
import { useAppView, type AppTab } from "@/stores/app-view";
import { cn } from "@/lib/utils";

const NAV: Array<{
  id: AppTab;
  label: string;
  icon: typeof Inbox;
  disabled?: boolean;
  badge?: string;
}> = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "inbox", label: "Inbox", icon: Inbox, badge: "Demo" },
  { id: "accounts", label: "Connected accounts", icon: Link2 },
  { id: "settings", label: "Settings", icon: Settings },
];

function useNavClick() {
  return (id: AppTab) => useAppView.getState().setAppTab(id);
}

function NavList({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const appTab = useAppView((s) => s.appTab);
  const navigate = useNavClick();

  return (
    <nav aria-label="Main navigation" className={cn("flex flex-col gap-1.5 px-3")}>
      {NAV.map((item) => {
        const active = appTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            aria-current={active ? "page" : undefined}
            title={collapsed ? item.label : undefined}
            onClick={() => {
              navigate(item.id);
              onNavigate?.();
            }}
            className={cn(
              "group flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-all duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
              collapsed && "justify-center px-0",
              active
                ? "bg-gradient-brand text-white shadow-pill"
                : item.disabled
                  ? "cursor-not-allowed text-muted-foreground/60"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )}
          >
            <item.icon
              className={cn(
                "size-[18px] shrink-0 transition-transform duration-150",
                !item.disabled && !active && "group-hover:scale-110"
              )}
              aria-hidden
            />
            {!collapsed && (
              <>
                <span className="flex-1 text-left">{item.label}</span>
                {item.badge && (
                  <Badge
                    variant={active ? "outline" : "secondary"}
                    className={cn(
                      "rounded-full px-2",
                      active && "border-white/40 bg-white/15 text-white"
                    )}
                  >
                    {item.badge}
                  </Badge>
                )}
              </>
            )}
            {collapsed && item.badge && (
              <span className="absolute right-1.5 top-1 size-2 rounded-full bg-gradient-brand" aria-hidden />
            )}
          </button>
        );
      })}
    </nav>
  );
}

function Sidebar() {
  const collapsed = useAppView((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppView((s) => s.toggleSidebar);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-sidebar/80 backdrop-blur transition-[width] duration-200 md:flex",
        collapsed ? "w-[76px]" : "w-64"
      )}
    >
      <div className={cn("flex h-16 items-center border-b border-border/70", collapsed ? "justify-center px-2" : "px-4")}>
        <BrandLogo showWordmark={!collapsed} />
      </div>

      <div className="flex-1 overflow-y-auto py-3">
        <NavList collapsed={collapsed} />
      </div>

      <div className="border-t border-border/70 p-3">
        {!collapsed && (
          <div className="mb-3 rounded-xl bg-gradient-brand-soft p-3">
            <p className="text-xs font-bold text-foreground">Free plan</p>
            <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
              Configurable plans arrive in Phase 8. No payment required.
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-pressed={collapsed}
          className={cn(
            "flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            collapsed && "justify-center px-0"
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" aria-hidden />
          ) : (
            <>
              <PanelLeftClose className="size-4" aria-hidden />
              <span>Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}

function MobileTabBar() {
  const appTab = useAppView((s) => s.appTab);
  const navigate = useNavClick();

  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {NAV.map((item) => {
          const active = appTab === item.id;
          return (
            <li key={item.id}>
              <button
                type="button"
                disabled={item.disabled}
                aria-current={active ? "page" : undefined}
                onClick={() => navigate(item.id)}
                className={cn(
                  "flex min-h-[56px] w-full flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  active ? "text-brand-violet" : "text-muted-foreground",
                  item.disabled && "cursor-not-allowed opacity-50"
                )}
              >
                <span
                  className={cn(
                    "flex items-center justify-center rounded-xl px-3.5 py-1 transition-colors",
                    active && "bg-gradient-brand text-white shadow-pill"
                  )}
                >
                  <item.icon className="size-[18px]" aria-hidden />
                </span>
                {item.label.split(" ")[0]}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="size-10"
    >
      <Sun className="size-4 dark:hidden" aria-hidden />
      <Moon className="size-4 hidden dark:block" aria-hidden />
    </Button>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const appTab = useAppView((s) => s.appTab);
  const reducedMotion = useReducedMotion();

  return (
    <div className="flex min-h-screen flex-col">
      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="flex h-14 items-center gap-2 px-4">
          <div className="md:hidden">
            <BrandLogo showWordmark={false} />
          </div>
          <span className="hidden text-sm font-semibold text-muted-foreground md:block">
            {NAV.find((n) => n.id === appTab)?.label ?? "ReplyMate AI"}
          </span>

          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="min-h-[44px] px-3">
                  <span className="max-w-[160px] truncate">
                    {session?.user?.name ?? session?.user?.email ?? "Account"}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="flex flex-col">
                  <span className="truncate">{session?.user?.name ?? "—"}</span>
                  <span className="truncate text-xs font-normal text-muted-foreground">
                    {session?.user?.email}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => useAppView.getState().goApp("settings")}>
                  <Settings className="size-4" aria-hidden /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => signOut({ redirect: false })}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="size-4" aria-hidden /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Body: sidebar + content */}
      <div className="flex flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-6 md:px-8 md:pb-8">
          <div className="mx-auto w-full max-w-5xl">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={appTab}
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
                transition={{ duration: 0.18, ease: "easeOut" }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      {/* Footer sits outside main's padding; on mobile it clears the tab bar. */}
      <div className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <AppFooter />
      </div>
      <MobileTabBar />
    </div>
  );
}

// Bot icon is re-exported for backward compatibility (used by older references).
export { Bot };
