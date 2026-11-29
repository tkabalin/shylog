import { useEffect } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  IconCircleCheck,
  IconInfoCircle,
  IconAlertTriangle,
  IconAlertOctagon,
  IconLoader,
} from "@tabler/icons-react"

import { cn } from "cn"

import { useTheme } from "@/components/theme-provider"
import { sidebarFold } from "@/components/ui/sidebar"

// Shylog's own ThemeProvider in place of next-themes. Toasts are the
// board's inverted pill (RecentlyDeletedHifi), held clear of the tab bar on
// a phone and the home bar on every screen.
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme } = useTheme()
  useEffect(() => holdOnlyForMice(), [])

  return (
    <Sonner
      theme={theme}
      // Sonner's own CSS isn't in a layer, so it beats Tailwind's: the
      // board's type and size need !important.
      // On a desktop, centred on the content beside the sidebar, as the
      // dialogs are.
      className={cn(
        "toaster group !font-sans transition-[left] desk:!left-[calc(50%+var(--sidebar-offset)/2)]",
        sidebarFold
      )}
      position="bottom-center"
      // Left to itself, Sonner reads the direction from the page's computed
      // style on every render, forcing a style recalc on each navigation.
      dir="ltr"
      // Sonner switches to its mobile offset below 600px, not at desk:,
      // so both read index.css's --toast-bottom, which does.
      offset={{ bottom: "var(--toast-bottom)" }}
      mobileOffset={{
        bottom: "var(--toast-bottom)",
        left: "1rem",
        right: "1rem",
      }}
      icons={{
        success: <IconCircleCheck className="size-4" />,
        info: <IconInfoCircle className="size-4" />,
        warning: <IconAlertTriangle className="size-4" />,
        error: <IconAlertOctagon className="size-4" />,
        loading: <IconLoader className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--foreground)",
          "--normal-text": "var(--background)",
          "--normal-border": "transparent",
          "--border-radius": "14px",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          // A toast with a second line gets room above and below it, which
          // the board's one-line pill doesn't need.
          toast:
            "cn-toast !min-h-12 gap-3 !py-1 !pr-2 !pl-4 !font-sans !text-sm !font-medium shadow-[0_8px_24px_-8px_rgb(0_0_0/0.35)] has-[[data-description]]:!py-3",
          title: "truncate",
          // Sonner's grey is drawn for its own background, not the board's
          // inverted one, and all but disappears on it.
          description: "!text-background/75 !font-normal",
          // Reaches 44px tall for a finger, past its 36px pill.
          actionButton:
            "relative after:absolute after:inset-x-0 after:-inset-y-1 !h-9 !bg-transparent !px-2.5 !text-sm !font-semibold !text-background opacity-85 transition-opacity duration-150 hover:opacity-70 active:opacity-50 active:duration-0",
        },
      }}
      {...props}
    />
  )
}

// Sonner holds a toast while the mouse is over it, until mouseleave; a tap's
// emulated mouse events never leave, so it stayed up. Those after a touch
// don't reach React; a real mouse's do, as it sends pointer events first.
function holdOnlyForMice() {
  let touched = false
  const touch = (event: PointerEvent) => {
    touched = event.pointerType === "touch"
  }
  const toaster = (node: EventTarget | null) =>
    node instanceof Element && !!node.closest("[data-sonner-toaster]")
  // A mouseout's landing place is its relatedTarget, which React takes an
  // enter from; leaving a toast for a button still enters the button.
  const drop = (event: MouseEvent) => {
    const into = event.type === "mouseout" ? event.relatedTarget : event.target
    if (touched && toaster(into)) event.stopPropagation()
  }
  const options = { capture: true }
  document.addEventListener("pointerdown", touch, options)
  document.addEventListener("pointerup", touch, options)
  document.addEventListener("pointerover", touch, options)
  document.addEventListener("pointermove", touch, options)
  document.addEventListener("mouseover", drop, options)
  document.addEventListener("mouseout", drop, options)
  document.addEventListener("mousemove", drop, options)
  return () => {
    document.removeEventListener("pointerdown", touch, options)
    document.removeEventListener("pointerup", touch, options)
    document.removeEventListener("pointerover", touch, options)
    document.removeEventListener("pointermove", touch, options)
    document.removeEventListener("mouseover", drop, options)
    document.removeEventListener("mouseout", drop, options)
    document.removeEventListener("mousemove", drop, options)
  }
}

export { Toaster }
