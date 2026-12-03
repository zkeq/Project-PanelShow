"use client"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ExternalLink } from "lucide-react"

interface DemoFrameProps {
  title: string
  previewUrl?: string
  mobilePreviewUrl?: string
  viewMode: "desktop" | "mobile"
  isLoading: boolean
  error: boolean
  onLoad: () => void
  onError: () => void
}

export default function DemoFrame({
  title,
  previewUrl,
  mobilePreviewUrl,
  viewMode,
  isLoading,
  error,
  onLoad,
  onError,
}: DemoFrameProps) {
  const iframeSrc =
    viewMode === "mobile"
      ? mobilePreviewUrl || previewUrl
      : previewUrl

  const hasIframeSrc = Boolean(iframeSrc)

  return (
    <div className="relative">
      <div
        className={`
          relative max-h-[calc(var(--portfolio-viewport-height)*0.82)] overflow-hidden rounded-lg border bg-white shadow-2xl
          ${
            viewMode === "desktop"
              ? "h-[900px] w-[1440px] max-w-[calc(var(--portfolio-viewport-width)*0.95)]"
              : "h-[844px] w-[390px] max-w-[calc(var(--portfolio-viewport-width)*0.9)]"
          }
          transition-all duration-500 ease-in-out
        `}
      >
        {/* Loading State */}
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
            <div className="text-center">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
              <p className="text-sm text-muted-foreground">加载演示中...</p>
            </div>
          </div>
        )}

        {/* Error State */}
        {error && hasIframeSrc && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
                <ExternalLink className="w-6 h-6 text-destructive" />
              </div>
              <p className="text-sm text-muted-foreground mb-4">无法在 iframe 中加载演示</p>
              <Button variant="outline" size="sm" asChild>
                <a href={iframeSrc ?? "#"} target="_blank" rel="noopener noreferrer">
                  在新标签页中打开
                  <ExternalLink className="w-4 h-4 ml-2" />
                </a>
              </Button>
            </div>
          </div>
        )}

        {/* Iframe */}
        {hasIframeSrc ? (
          <iframe
            id="demo-preview-frame"
            src={iframeSrc}
            className="w-full h-full border-0"
            onLoad={onLoad}
            onError={onError}
            title={`${title} Demo`}
            sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm z-10">
            <div className="text-center">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                <ExternalLink className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">暂无可用的演示地址</p>
            </div>
          </div>
        )}

        {/* Mobile Frame Decoration */}
        {viewMode === "mobile" && (
          <>
            {/* Notch */}
            <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-32 h-6 bg-black rounded-b-2xl z-20"></div>
            {/* Home Indicator */}
            <div className="absolute bottom-2 left-1/2 transform -translate-x-1/2 w-32 h-1 bg-black/20 rounded-full z-20"></div>
          </>
        )}
      </div>

      {/* Device Label */}
      <div className="text-center mt-4">
        <Badge variant="outline" className="text-xs">
          {viewMode === "desktop" ? "PC端 (1440×900)" : "移动端 (390×844)"}
        </Badge>
      </div>
    </div>
  )
}
