"use client"

import { useToast } from "@/hooks/use-toast"
import { CheckCircle2, Info, TriangleAlert } from "lucide-react"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

// Variant icon: semantics are conveyed by icon + text, never color alone.
const VARIANT_ICONS = {
  success: CheckCircle2,
  destructive: TriangleAlert,
  default: Info,
} as const

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, variant, ...props }) {
        const key = (variant ?? "default") as keyof typeof VARIANT_ICONS
        const Icon = VARIANT_ICONS[key] ?? Info
        const iconClass =
          key === "success"
            ? "text-success"
            : key === "destructive"
              ? "text-current"
              : "text-brand-violet"
        return (
          <Toast key={id} variant={variant} {...props}>
            <Icon className={`size-4 shrink-0 ${iconClass}`} aria-hidden />
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      <ToastViewport />
    </ToastProvider>
  )
}
