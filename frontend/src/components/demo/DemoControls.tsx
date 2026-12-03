"use client"

import { Button } from "@/components/ui/button"
import { Monitor, Smartphone, ExternalLink, ArrowLeft, RotateCcw } from "lucide-react"
import Link from "next/link"
import { usePortfolioProjectPath, usePortfolioShareHomePath } from "@/hooks/usePortfolioHomePath"

interface DemoControlsProps {
  title: string
  username: string
  projectId: string
  viewMode: "desktop" | "mobile"
  onViewModeChange: (mode: "desktop" | "mobile") => void
  onRefresh: () => void
  previewUrl?: string
  mobilePreviewUrl?: string
  demoType?: "main" | "feature"
}

export default function DemoControls({
  title,
  username,
  projectId,
  viewMode,
  onViewModeChange,
  onRefresh,
  previewUrl,
  mobilePreviewUrl,
  demoType = "feature", // 默认为功能演示
}: DemoControlsProps) {
  const projectPath = usePortfolioProjectPath(username, projectId)
  const shareHomePath = usePortfolioShareHomePath()
  const currentPreviewUrl =
    viewMode === "mobile"
      ? mobilePreviewUrl || previewUrl
      : previewUrl

  const hasPreview = Boolean(currentPreviewUrl)

  return (
    <div className="sticky top-14 z-40 border-b bg-background/80 backdrop-blur-sm">
      <div className="mx-auto px-4 py-4 max-w-[1440px]">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={shareHomePath ?? projectPath}>
              <Button variant="ghost" size="sm">
                <ArrowLeft className="w-4 h-4 mr-2" />
                返回
              </Button>
            </Link>
            <div>
              <h1 className="text-xl font-bold">{title}</h1>
              <p className="text-sm text-muted-foreground">
                {demoType === "main" ? "项目首页演示" : "实时演示"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* View Mode Toggle - 在移动端隐藏 */}
            <div className="hidden md:flex items-center gap-1 p-1 bg-muted rounded-lg">
              <Button
                variant={viewMode === "desktop" ? "default" : "ghost"}
                size="sm"
                onClick={() => onViewModeChange("desktop")}
                className="h-8"
              >
                <Monitor className="w-4 h-4 mr-1" />
                PC端
              </Button>
              <Button
                variant={viewMode === "mobile" ? "default" : "ghost"}
                size="sm"
                onClick={() => onViewModeChange("mobile")}
                className="h-8"
              >
                <Smartphone className="w-4 h-4 mr-1" />
                移动端
              </Button>
            </div>

            {/* Refresh Button */}
            <Button variant="outline" size="sm" onClick={onRefresh}>
              <RotateCcw className="w-4 h-4" />
            </Button>

            {/* External Link */}
            {hasPreview ? (
              <Button variant="outline" size="sm" asChild>
                <a href={currentPreviewUrl ?? "#"} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="w-4 h-4" />
                </a>
              </Button>
            ) : (
              <Button variant="outline" size="sm" disabled>
                <ExternalLink className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
