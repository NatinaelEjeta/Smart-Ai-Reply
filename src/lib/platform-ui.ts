// Platform brand presentation map — single source for platform icons and
// gradient token classes (colors themselves live ONLY in globals.css tokens).

import type { LucideIcon } from "lucide-react";
import { Facebook, Instagram, Mail, MessageCircle, Send } from "lucide-react";

export interface PlatformBrand {
  label: string;
  icon: LucideIcon;
  /** Gradient class for avatar/brand chips (decorative, no text on top). */
  chipClass: string;
  /** Text color token for inline icon accents (AA-checked deep variant). */
  textClass: string;
}

export const PLATFORM_BRAND: Record<string, PlatformBrand> = {
  INSTAGRAM: {
    label: "Instagram",
    icon: Instagram,
    chipClass: "bg-gradient-instagram",
    textClass: "text-platform-instagram-deep",
  },
  FACEBOOK: {
    label: "Facebook",
    icon: Facebook,
    chipClass: "bg-gradient-facebook",
    textClass: "text-platform-facebook-deep",
  },
  WHATSAPP: {
    label: "WhatsApp",
    icon: MessageCircle,
    chipClass: "bg-gradient-whatsapp",
    textClass: "text-platform-whatsapp-deep",
  },
  TELEGRAM: {
    label: "Telegram",
    icon: Send,
    chipClass: "bg-gradient-telegram",
    textClass: "text-platform-telegram-deep",
  },
  GMAIL: {
    label: "Gmail",
    icon: Mail,
    chipClass: "bg-gradient-gmail",
    textClass: "text-platform-gmail-deep",
  },
};

export function platformBrand(platform: string): PlatformBrand {
  return (
    PLATFORM_BRAND[platform] ?? {
      label: platform,
      icon: MessageCircle,
      chipClass: "bg-gradient-brand-decor",
      textClass: "text-brand-violet",
    }
  );
}

/** Initials for avatar circles (max 2 chars). */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || first.toUpperCase();
}
