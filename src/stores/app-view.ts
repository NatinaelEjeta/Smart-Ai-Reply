// View state for the single-route shell.
// Views are isolated component trees so they can be lifted into real routes
// (/inbox, /settings, ...) when deployed outside the preview environment —
// see docs/ARCHITECTURE.md §9 (Route lift-out plan).

import { create } from "zustand";

export type AppView = "landing" | "auth" | "app";
export type AuthMode = "signin" | "signup" | "forgot" | "reset" | "verify";
export type AppTab = "overview" | "inbox" | "accounts" | "settings";

interface AppViewState {
  view: AppView;
  authMode: AuthMode;
  /** one-time token prefilled from a mail link (?verify= / ?reset=) */
  authToken?: string;
  appTab: AppTab;
  /** Desktop sidebar collapsed to an icon rail (tablet-friendly). */
  sidebarCollapsed: boolean;
  go: (view: AppView) => void;
  goAuth: (mode: AuthMode, token?: string) => void;
  goApp: (tab?: AppTab) => void;
  setAppTab: (tab: AppTab) => void;
  toggleSidebar: () => void;
  reset: () => void;
}

export const useAppView = create<AppViewState>((set) => ({
  view: "landing",
  authMode: "signin",
  authToken: undefined,
  appTab: "overview",
  sidebarCollapsed: false,
  go: (view) => set({ view }),
  goAuth: (authMode, authToken) =>
    set({ view: "auth", authMode, authToken: authToken ?? undefined }),
  goApp: (tab) => set({ view: "app", ...(tab ? { appTab: tab } : {}) }),
  setAppTab: (appTab) => set({ appTab }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  reset: () =>
    set({ view: "landing", authMode: "signin", authToken: undefined }),
}));
