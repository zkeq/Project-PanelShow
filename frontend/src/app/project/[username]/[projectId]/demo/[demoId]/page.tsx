"use client"

import { useState, useEffect, use } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ArrowLeft, Loader2 } from "lucide-react"
import Link from "next/link"
import HeaderNavigation from '@/components/layout/HeaderNavigation'
import BackgroundDecorations from '@/components/layout/BackgroundDecorations'
import DemoControls from '@/components/demo/DemoControls'
import DemoFrame from '@/components/demo/DemoFrame'
import ProjectInfo from '@/components/demo/ProjectInfo'
import DemoInfo from '@/components/demo/DemoInfo'
import FeatureGallery from '@/components/project/FeatureGallery'
import { fetchProjectDetail } from '@/lib/api'
import { usePortfolioPageTitle } from '@/hooks/usePortfolioPageTitle'
import type {
  DemoContent,
  DemoScreenshot,
  FeatureHighlight,
  ProjectOverview,
  ProjectDetailApiData,
} from '@/types/demo'
import { useProfileData } from '@/hooks/useProfileData'

interface DemoPageProps {
  params: Promise<{
    username: string
    projectId: string
    demoId: string
  }>
}

type ViewMode = "desktop" | "mobile"

const getPreviewUrlForView = (content: DemoContent | null, viewMode: ViewMode) => {
  if (!content) return undefined
  return viewMode === "mobile"
    ? content.mobilePreviewUrl || content.previewUrl
    : content.previewUrl
}

const toStringOrFallback = (value: unknown, fallback: string) =>
  typeof value === "string" && value.trim().length > 0 ? value : fallback

const toOptionalUrl = (value: unknown) =>
  typeof value === "string" && value.trim().length > 0 ? value : undefined

const toOptionalText = (value: unknown) =>
  typeof value === "string" ? value : undefined

function normalizeScreenshots(raw: unknown): DemoScreenshot[] {
  if (!Array.isArray(raw)) return []

  return raw.flatMap((item, index) => {
    if (!item || typeof item !== "object") return []
    const record = item as Record<string, unknown>
    const src = toOptionalUrl(record.url) ?? toOptionalUrl(record.src)
    if (!src) return []
    const description = toOptionalText(record.description)
    const label = toStringOrFallback(record.name, `截图 ${index + 1}`)
    return [{ src, label, description, alt: description || label }]
  })
}

const normalizeFeatureHighlights = (raw: unknown): FeatureHighlight[] => {
  if (!Array.isArray(raw)) return []

  const highlights: FeatureHighlight[] = []

  raw.forEach((item, index) => {
    if (!item || typeof item !== "object") return

    const record = item as Record<string, unknown>
    const idValue = record.id
    let id: string | undefined

    if (typeof idValue === "string" && idValue.trim().length > 0) {
      id = idValue
    } else if (typeof idValue === "number") {
      id = String(idValue)
    }

    const title = toOptionalText(record.title)

    if (!id && title) {
      id = `feature-${index + 1}`
    }

    if (!id) return

    highlights.push({
      id,
      title,
      description: toOptionalText(record.description),
      previewUrl: toOptionalUrl(record.previewUrl),
      mobilePreviewUrl: toOptionalUrl(record.mobilePreviewUrl),
      leftMarkdown: toOptionalText(record.leftMarkdown),
      rightMarkdown: toOptionalText(record.rightMarkdown),
      screenshots: normalizeScreenshots(record.screenshots),
    })
  })

  return highlights
}

export default function ProjectDemoPage({ params }: DemoPageProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("mobile")
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(false)
  const [projectLoading, setProjectLoading] = useState(true)
  const [projectError, setProjectError] = useState<string | null>(null)
  const [projectInfo, setProjectInfo] = useState<ProjectOverview | null>(null)
  const [demoContent, setDemoContent] = useState<DemoContent | null>(null)

  const { username, projectId, demoId } = use(params)
  const encodedUsername = encodeURIComponent(username)
  const encodedProjectId = encodeURIComponent(projectId)
  const profileData = useProfileData(username)
  usePortfolioPageTitle(username, profileData.profile, projectInfo?.name)
  const headerAvatar =
    typeof profileData.profile?.avatar === 'string' && profileData.profile.avatar.trim().length > 0
      ? profileData.profile.avatar
      : undefined
  const headerDisplayName = (() => {
    const siteTitle =
      typeof profileData.profile?.siteTitle === 'string' && profileData.profile.siteTitle.trim().length > 0
        ? profileData.profile.siteTitle.trim()
        : undefined
    if (siteTitle) return siteTitle
    const name =
      typeof profileData.profile?.name === 'string' && profileData.profile.name.trim().length > 0
        ? profileData.profile.name.trim()
        : undefined
    return name
  })()

  useEffect(() => {
    const updateViewMode = () => {
      const isMobile = window.innerWidth < 768
      setViewMode(isMobile ? "mobile" : "desktop")
    }

    updateViewMode()
    window.addEventListener("resize", updateViewMode)

    return () => window.removeEventListener("resize", updateViewMode)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    setProjectLoading(true)
    setProjectError(null)

    fetchProjectDetail(username, projectId, { signal: controller.signal })
      .then((response) => {
        const data = (response?.data ?? {}) as Partial<ProjectDetailApiData>
        if (!data) {
          throw new Error("未获取到项目演示信息")
        }

        const name = toStringOrFallback(data.name, "项目演示")

        const overview: ProjectOverview = {
          name,
          description: typeof data.description === "string" ? data.description : "",
          hidden: data.hidden === true,
          tags: Array.isArray(data.tags)
            ? data.tags.filter((tag): tag is string => typeof tag === "string")
            : [],
        }

        const highlights = normalizeFeatureHighlights(data.featureHighlights)
        const numericDemoId = Number.parseInt(demoId, 10)

        const highlight =
          highlights.find((item) => item.id === demoId) ??
          (!Number.isNaN(numericDemoId) && numericDemoId > 0
            ? highlights[numericDemoId - 1]
            : undefined)

        if (!highlight) {
          setProjectInfo(overview)
          setDemoContent(null)
          setProjectError("未找到对应的特色演示")
          return
        }

        const demo: DemoContent = {
          title: toStringOrFallback(highlight.title, name),
          description: highlight.description,
          previewUrl: highlight.previewUrl ?? toOptionalUrl(data.previewUrl),
          mobilePreviewUrl:
            highlight.mobilePreviewUrl ?? toOptionalUrl(data.mobilePreviewUrl),
          sourceUrl: toOptionalUrl(data.sourceUrl),
          leftMarkdown: highlight.leftMarkdown ?? toOptionalText(data.leftSidebarMarkdown),
          rightMarkdown:
            highlight.rightMarkdown ?? toOptionalText(data.rightSidebarMarkdown),
          screenshots: highlight.screenshots,
        }

        setProjectInfo(overview)
        setDemoContent(demo)
        setProjectError(null)
      })
      .catch((err: unknown) => {
        if (err instanceof Error) {
          if (err.name === "AbortError") return
          setProjectError(err.message || "加载演示信息失败")
        } else {
          setProjectError("加载演示信息失败")
        }
        setProjectInfo(null)
        setDemoContent(null)
      })
      .finally(() => {
        setProjectLoading(false)
      })

    return () => controller.abort()
  }, [username, projectId, demoId])

  useEffect(() => {
    const previewForView = getPreviewUrlForView(demoContent, viewMode)

    if (previewForView) {
      setIsLoading(true)
      setError(false)
    } else {
      setIsLoading(false)
      setError(false)
    }
  }, [viewMode, demoContent])

  const handleIframeLoad = () => {
    setIsLoading(false)
    setError(false)
  }

  const handleIframeError = () => {
    setIsLoading(false)
    setError(true)
  }

  const refreshDemo = () => {
    const previewForView = getPreviewUrlForView(demoContent, viewMode)

    if (!previewForView) return

    setIsLoading(true)
    setError(false)

    const iframe = document.getElementById("demo-preview-frame") as HTMLIFrameElement | null
    if (iframe) {
      iframe.src = previewForView
    } else {
      setIsLoading(false)
    }
  }

  if (projectLoading) {
    return (
      <div className="relative min-h-[var(--portfolio-viewport-height)] bg-background">
        <div className="fixed inset-0 z-0">
          <BackgroundDecorations />
        </div>

        <HeaderNavigation
          username={username}
          avatar={headerAvatar}
          displayName={headerDisplayName}
          backHref={`/project/${encodedUsername}/${encodedProjectId}`}
          titleHref={`/project/${encodedUsername}`}
        />

        <div className="relative z-10 flex min-h-[calc(var(--portfolio-viewport-height)_-_3.5rem)] items-center justify-center">
          <Card className="p-8 text-center max-w-md mx-4 space-y-4">
            <Loader2 className="w-8 h-8 mx-auto animate-spin text-muted-foreground" />
            <h1 className="text-xl font-semibold">加载项目演示中...</h1>
            <p className="text-sm text-muted-foreground">
              正在从服务获取最新的演示信息，请稍候。
            </p>
          </Card>
        </div>
      </div>
    )
  }

  if (projectError || !projectInfo || !demoContent) {
    return (
      <div className="relative min-h-[var(--portfolio-viewport-height)] bg-background">
        <div className="fixed inset-0 z-0 overflow-hidden">
          <BackgroundDecorations />
          <div className="absolute inset-0 overflow-hidden">
            <div
              className="absolute top-20 right-20 w-60 h-60 bg-gradient-radial from-blue-400/15 via-purple-400/8 to-transparent rounded-full blur-3xl animate-pulse"
              style={{
                background:
                  "radial-gradient(circle, rgba(59, 130, 246, 0.12) 0%, rgba(168, 85, 247, 0.06) 50%, transparent 100%)",
                animation: "float 8s ease-in-out infinite",
              }}
            />
            <div
              className="absolute bottom-40 left-20 w-80 h-80 bg-gradient-radial from-purple-400/15 via-cyan-400/8 to-transparent rounded-full blur-3xl animate-pulse delay-1000"
              style={{
                background:
                  "radial-gradient(circle, rgba(168, 85, 247, 0.12) 0%, rgba(34, 211, 238, 0.06) 50%, transparent 100%)",
                animation: "float 10s ease-in-out infinite reverse",
              }}
            />
            <div
              className="absolute top-1/3 right-1/4 w-40 h-40 bg-gradient-radial from-cyan-400/12 via-transparent to-transparent rounded-full blur-2xl animate-pulse"
              style={{
                background:
                  "conic-gradient(from 45deg at 50% 50%, transparent 0deg, rgba(34, 211, 238, 0.08) 90deg, transparent 180deg, rgba(168, 85, 247, 0.08) 270deg, transparent 360deg)",
                animation: "float 12s ease-in-out infinite",
                animationDelay: "2s",
              }}
            />
          </div>
        </div>

        <HeaderNavigation
          username={username}
          avatar={headerAvatar}
          displayName={headerDisplayName}
          backHref={`/project/${encodedUsername}/${encodedProjectId}`}
          titleHref={`/project/${encodedUsername}`}
        />

        <div className="relative z-10 flex min-h-[calc(var(--portfolio-viewport-height)_-_3.5rem)] items-center justify-center">
          <Card className="p-8 text-center max-w-md mx-4 space-y-4">
            <h1 className="text-2xl font-bold">项目演示未找到</h1>
            <p className="text-sm text-muted-foreground">
              {projectError ?? "请求的项目演示未找到。"}
            </p>
            <Link href={`/project/${username}/${projectId}`}>
              <Button>
                <ArrowLeft className="w-4 h-4 mr-2" />
                返回项目详情
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="relative min-h-[var(--portfolio-viewport-height)] bg-background">
      {projectInfo?.hidden && <meta name="robots" content="noindex, nofollow" />}
      <div className="fixed inset-0 z-0 overflow-hidden">
        <BackgroundDecorations />
        <div className="absolute inset-0 overflow-hidden">
          <div
            className="absolute top-20 right-20 w-60 h-60 bg-gradient-radial from-blue-400/15 via-purple-400/8 to-transparent rounded-full blur-3xl animate-pulse"
            style={{
              background:
                "radial-gradient(circle, rgba(59, 130, 246, 0.12) 0%, rgba(168, 85, 247, 0.06) 50%, transparent 100%)",
              animation: "float 8s ease-in-out infinite",
            }}
          />
          <div
            className="absolute bottom-40 left-20 w-80 h-80 bg-gradient-radial from-purple-400/15 via-cyan-400/8 to-transparent rounded-full blur-3xl animate-pulse delay-1000"
            style={{
              background:
                "radial-gradient(circle, rgba(168, 85, 247, 0.12) 0%, rgba(34, 211, 238, 0.06) 50%, transparent 100%)",
              animation: "float 10s ease-in-out infinite reverse",
            }}
          />
          <div
            className="absolute top-1/3 right-1/4 w-40 h-40 bg-gradient-radial from-cyan-400/12 via-transparent to-transparent rounded-full blur-2xl animate-pulse"
            style={{
              background:
                "conic-gradient(from 45deg at 50% 50%, transparent 0deg, rgba(34, 211, 238, 0.08) 90deg, transparent 180deg, rgba(168, 85, 247, 0.08) 270deg, transparent 360deg)",
              animation: "float 12s ease-in-out infinite",
              animationDelay: "2s",
            }}
          />
        </div>
      </div>

      <HeaderNavigation
        username={username}
        avatar={headerAvatar}
        displayName={headerDisplayName}
        backHref={`/project/${encodedUsername}/${encodedProjectId}`}
        titleHref={`/project/${encodedUsername}`}
      />

      <DemoControls
        title={demoContent.title || projectInfo.name}
        username={username}
        projectId={projectId}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onRefresh={refreshDemo}
        previewUrl={demoContent.previewUrl}
        mobilePreviewUrl={demoContent.mobilePreviewUrl}
      />

      <div className="relative z-10 mx-auto px-4 py-6 max-w-[1440px]">
        <div className="flex flex-col items-center">
          <ProjectInfo project={projectInfo} />

          <DemoFrame
            title={demoContent.title || projectInfo.name}
            previewUrl={demoContent.previewUrl}
            mobilePreviewUrl={demoContent.mobilePreviewUrl}
            viewMode={viewMode}
            isLoading={isLoading}
            error={error}
            onLoad={handleIframeLoad}
            onError={handleIframeError}
          />

          {!!demoContent.screenshots?.length && (
            <section aria-labelledby="feature-screenshots" className="w-full max-w-5xl space-y-3 py-6">
              <h2 id="feature-screenshots" className="text-lg font-semibold">功能截图</h2>
              {demoContent.description && (
                <p className="text-sm leading-relaxed text-muted-foreground">{demoContent.description}</p>
              )}
              <FeatureGallery images={demoContent.screenshots} />
            </section>
          )}

          <DemoInfo content={demoContent} />
        </div>
      </div>
    </div>
  )
}
