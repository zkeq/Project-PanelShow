import { CANONICAL_API_ORIGIN } from "@/lib/site-domain";

export function agentPublishPrompt({
  apiOrigin,
  key,
  site,
  projectId,
  create = false,
}: {
  apiOrigin: string;
  key: string;
  site: string;
  projectId: string | null;
  create?: boolean;
}) {
  const action = projectId
    ? `更新 ${site} 的现有作品 ${projectId}。先读取 ${apiOrigin}/api/projects/${encodeURIComponent(site)}/${encodeURIComponent(projectId)}。发布 JSON 必须包含 "project_id": ${JSON.stringify(projectId)}，其余字段只提交用户要求修改的内容。确认返回 operation 为 update 且 project_id 一致。`
    : create
      ? `为 ${site} 创建一个新的公开作品，发布 JSON 省略 project_id。请在本轮实际发布。`
      : `维护 ${site} 的作品集。使用同一把 Agent SK 请求 ${apiOrigin}/api/projects/${encodeURIComponent(site)}?include_hidden=true，可读取全部作品（包括隐藏作品）。根据实际任务和接口规范操作，维护现有作品时填写 project_id。`;

  return `${create ? "请阅读当前工作区的项目，把它整理成一份可公开展示的 PanelShow 技术作品。" : "请协助维护 PanelShow 作品集。"} ${action}

根据当前任务选择需要执行的步骤，以下作品整理和发布要求适用于相应操作。

接口规范：${apiOrigin}/api/agent/v1/schema
发布 API：${apiOrigin}
Agent SK：${key}

### 1. 找到能代表项目的体验

阅读 README、依赖清单、应用入口、关键组件、服务端实现、测试和部署配置。找到线上演示或运行本地版本，实际操作至少一条完整路径。遇到动画、播放、实时同步、数据流或复杂编辑器时，进入实际交互界面，触发核心操作，观察前后状态并对照源码。记录每项亮点的入口、实现文件、可观察结果和适合公开展示的素材。若工作区有多个独立项目且意图不明，先确认目标。

### 2. 用作品集语言填写名称和说明

name 填项目正式名称，可加简短用途，例如「Tempo · 个人音乐时间轴」。编辑已有作品时沿用原名。description 用一句话说明项目做什么。

写正文前，从以下作品集中找到与当前项目对应的案例，读取 API 响应里的 data.projectIntroduction。直接参考该作品正文的语言、组织方式、篇幅和技术深度。

- SparkAI 前端 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/sparkai-frontend-v6.6.4-new
- SparkAI 视频生成平台 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/sparkai-video-extend-v6.6.4
- IMYAI 智能助手官网 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/imyai-intelligent-assistant
- Self Music 私人音乐流媒体平台 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/self-music-platform
- Project-PanelShow 作品集平台 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/project-panelshow-2025
- 渺软公益 CDN 平台 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/miaorun-free-cdn-platform
- Self Cinema 私人影院系统 ${CANONICAL_API_ORIGIN}/api/projects/zkeq/self-cinema-private-theater-system

参考2-4篇相似的示例项目进行组织正文。多用 emoji，参考示例项目，然后要点简洁清楚，技术点明确

「项目架构」单独写，说明各层模块的职责、接口如何连接、核心数据如何经过这些模块，以及实际部署方式。复杂项目补一张分层 Mermaid 架构图，标出关键数据流。结构和篇幅按项目的复杂度决定。

### 3. 准备 20 项概览并规划展示位

overview 必须是 20 个不同的项，每项填写 label、简短 value 和语义对应的 icon。用接口规范中的 Iconify 官方集合、图标清单或搜索链接查询，每项从官方结果自己选择并填写完整的「图标集:图标名」。亮点也可按同样方式填写 icon。tags 另作主题分类。把最能概括项目的 4 项放第 1–4 位，帮助理解关键实现的 4 项放第 5–8 位，其余可核实细节放第 9–20 位。首页显示前 4 项，详情侧栏显示前 8 项，详情概览显示全部 20 项。

固定值填 value。动态指标同时填静态 value 和 value_api，使用公开、无需凭据且支持 CORS 的 HTTPS JSON GET 接口。先验证响应，再用 json_path 指定字符串或数值字段。例如 {"url":"https://api.github.com/repos/zkeq/Project-PanelShow","json_path":["stargazers_count"],"suffix":" stars"}，嵌套字段写 ["data","total"]。使用当前作品的数据源。

自定义动态计算在管理端填 valueCode。填写 JavaScript 函数体，可用 await fetch(...) 读取公开 API，解析 JSON 后 return 字符串或数字。Agent 发布请求的动态指标填 value_api。展示值、脚本和数据源只使用可公开的信息。

### 4. 主动截图并准备演示

为适合演示的功能制作亮点图集，组数按项目实际需要决定，把核心体验排第一。先检查能否使用浏览器、设备或截图工具。当 Agent 具备截图能力时，必须主动打开线上演示或启动本地项目，亲手操作关键功能，并在本轮拍摄真实运行画面。每个可视化亮点拍摄 4–6 张，覆盖关键动作和不同状态。动态效果至少拍摄两个可辨别的实际时刻。

桌面默认输出 2560×1440，移动端保持原比例，长边目标 2560 像素。每次截图前等内容、字体和可见图片加载完成，确认没有骨架屏、裂图或空白。首张主图是封面，为每张图提供简短 title 和说明确切状态的 caption。demo_url 指向可直接体验的页面。检查截图和正文中的敏感内容。确实没有截图能力时，跳过截图字段并继续发布。

### 5. 提交前校验并确认发布

提交前按 schema 核对字段、概览顺序、图标和演示链接。

发布范围包含截图且 Agent 具备截图能力时，先完成第 4 步的主动截图，再把通过检查的图片上传到对应图集。检查单张文件大小符合 schema 的 asset_upload.max_bytes，再向 reserve 接口发送 JSON，按文件填写 content_type 和实际字节数 size。使用响应中 upload.url 和 upload.headers，将原始文件以 PUT 直传腾讯云 COS，逐项带上签名所需的请求头。COS 请求无需 Agent SK。上传成功后，用同一把 SK 调用 complete 接口，再将已确认的 asset_id 填入对应图集。签名 URL 和 SK 都只用于对应请求，避免把它们写进作品说明或交付内容。

使用上方的 SK 作为 Authorization: Bearer 凭证，调用 POST ${apiOrigin}/api/agent/v1/publish。同一把 SK 在七天内可读取本站全部作品、新建、更新和上传图片。每次新提交使用新的 Idempotency-Key，同一笔超时重试沿用原键和原内容。

发布成功后，只用返回的 project_id 发起一次 GET ${apiOrigin}/api/projects/${encodeURIComponent(site)}/<project_id>，核对 JSON 中的 data.id 和 data.name，随后交付项目名和发布接口返回的公开链接。`;
}
