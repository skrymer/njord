import * as React from "react"

import { Badge } from "@/components/ui/badge"

let pixel: CanvasRenderingContext2D | null | undefined

/** One reusable 1×1 canvas, made on first use. */
function pixelContext() {
  if (pixel === undefined) {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 1
    pixel = canvas.getContext("2d", { willReadFrequently: true })
  }
  return pixel
}

// Resolves any CSS color (hex, rgb, oklch, color-mix) to sRGB by painting one pixel.
// Translucent colors are composited over the backdrop, as the browser would.
function toRgb(color: string, backdrop = "#fff") {
  const context = pixelContext()
  if (!context) {
    return null
  }
  context.fillStyle = backdrop
  context.fillRect(0, 0, 1, 1)
  context.fillStyle = color
  context.fillRect(0, 0, 1, 1)
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

function toHex(rgb: number[]) {
  return `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`
}

function luminance([r, g, b]: number[]) {
  const [R, G, B] = [r, g, b].map((value) => {
    const channel = value / 255
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

function contrast(a: number[], b: number[]) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const levels = [
  [7, "AAA"],
  [4.5, "AA"],
  [3, "AA Large"],
] as const

function wcagLevel(ratio: number) {
  return levels.find(([least]) => ratio >= least)?.[1] ?? "Fail"
}

/** A surface with its text colour, and the contrast between them, re-measured when the theme changes. */
export function ColorPair({
  name,
  background,
  foreground,
}: {
  name: string
  background: string
  foreground: string
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [info, setInfo] = React.useState<{ ratio: number; bg: string } | null>(
    null
  )

  React.useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const measure = () => {
      const style = getComputedStyle(element)
      const page = getComputedStyle(document.body).backgroundColor
      const bg = toRgb(style.backgroundColor, page)
      if (!bg) {
        return
      }
      const fg = toRgb(style.color, toHex(bg))
      if (fg) {
        setInfo({ ratio: contrast(bg, fg), bg: toHex(bg) })
      }
    }
    measure()
    // The theme lives in <html>'s class.
    const observer = new MutationObserver(measure)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    })
    return () => observer.disconnect()
  }, [])

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border">
      <div
        ref={ref}
        style={{
          backgroundColor: `var(--${background})`,
          color: `var(--${foreground})`,
        }}
        className="flex h-24 items-end justify-between p-4"
      >
        <span className="text-figure-lg">Aa</span>
        {info && (
          <Badge
            variant="outline"
            className="border-current/20 font-mono text-current"
          >
            {info.ratio.toFixed(2)} {wcagLevel(info.ratio)}
          </Badge>
        )}
      </div>
      <div className="flex flex-col gap-0.5 bg-background p-3">
        <span className="text-label">{name}</span>
        <span className="font-mono text-caption text-muted-foreground">
          --{background} / --{foreground}
        </span>
        {info && (
          <span className="font-mono text-caption text-muted-foreground">
            {info.bg}
          </span>
        )}
      </div>
    </div>
  )
}
