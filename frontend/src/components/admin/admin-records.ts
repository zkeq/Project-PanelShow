import { readProjectValueApi } from '@/lib/project-info';
import type { Project, TimelineItem } from '@/types/store';

const DEFAULT_THEME = {
  primary: 'from-blue-600 to-purple-600',
  secondary: 'from-blue-50 to-purple-50',
  background: 'bg-gradient-to-br from-blue-50/40 to-purple-50/40',
  text: 'text-blue-700',
  border: 'border-blue-200',
} as const;

export const FALLBACK_PREVIEW_IMAGE = '/Snipaste_2025-08-23_22-52-13.png';
const FALLBACK_AVATAR = 'https://avatars.githubusercontent.com/u/62864752';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const pickString = (value: unknown, fallback = ''): string =>
  typeof value === 'string' && value.trim().length > 0 ? value : fallback;

const pickNumber = (value: unknown, fallback = 0): number => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const normalizeImageSrc = (value: string | undefined | null, fallback = FALLBACK_PREVIEW_IMAGE): string => {
  if (!value) return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  if (trimmed.startsWith('data:')) return trimmed;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  return `/${trimmed.replace(/^\/+/, '')}`;
};

export const mapProjectFromApi = (raw: unknown, fallbackIndex = 0): Project => {
  if (!isRecord(raw)) {
    return {
      id: `${Date.now()}`,
      name: '未命名项目',
      description: '暂无项目描述',
      status: 'active',
      category: 'general',
      previewImage: FALLBACK_PREVIEW_IMAGE,
      updatedAt: new Date().toISOString().split('T')[0],
      attributes: [],
      themeColor: { ...DEFAULT_THEME },
    };
  }

  const allowedStatuses = new Set<Project['status']>(['active', 'maintained', 'completed', 'building']);
  const rawStatus = pickString(raw['status'], 'active').toLowerCase();

  // 支持对象格式的 status
  let statusValue = rawStatus;
  if (isRecord(raw['status'])) {
    statusValue = pickString(raw['status']['id'], 'active').toLowerCase();
  }

  const status = allowedStatuses.has(statusValue as Project['status'])
    ? (statusValue as Project['status'])
    : statusValue === 'archived'
      ? 'completed'
      : 'active';

  const themeCandidate = isRecord(raw['themeColor']) ? raw['themeColor'] : null;
  const themeCandidateAlt = isRecord(raw['theme_color']) ? raw['theme_color'] : null;
  const themeSource = themeCandidate || themeCandidateAlt;

  const themeColor = themeSource && typeof themeSource['primary'] === 'string'
    && typeof themeSource['secondary'] === 'string'
    && typeof themeSource['background'] === 'string'
    && typeof themeSource['text'] === 'string'
    && typeof themeSource['border'] === 'string'
      ? {
          primary: themeSource['primary'] as string,
          secondary: themeSource['secondary'] as string,
          background: themeSource['background'] as string,
          text: themeSource['text'] as string,
          border: themeSource['border'] as string,
        }
      : { ...DEFAULT_THEME };

  const attributesSource = raw['attributes'];
  const attributes = Array.isArray(attributesSource)
    ? attributesSource
        .filter(isRecord)
        .map((attr) => ({
          key: pickString(attr['key']),
          label: pickString(attr['label'], pickString(attr['key'], '属性')),
          value: pickString(attr['value'], '未填写'),
          icon: typeof attr['icon'] === 'string' ? (attr['icon'] as string) : undefined,
        }))
        .filter((attr) => attr.key.length > 0)
    : [];

  const previewImagesSource = raw['previewImages'];
  const previewImagesRaw = Array.isArray(previewImagesSource) ? previewImagesSource : [];
  const previewFallbackCandidate =
    pickString(raw['previewImage']) ||
    pickString(raw['preview_image']) ||
    (previewImagesRaw.find((item) => typeof item === 'string') as string | undefined);
  const previewFallback = normalizeImageSrc(previewFallbackCandidate, FALLBACK_PREVIEW_IMAGE);
  const previewImages = previewImagesRaw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => normalizeImageSrc(item, FALLBACK_PREVIEW_IMAGE));

  const previewUrlValue = pickString(raw['previewUrl'], pickString(raw['preview_url']));
  const mobilePreviewUrlValue = pickString(
    raw['mobilePreviewUrl'],
    pickString(raw['mobile_preview_url'])
  );
  const sourceUrlValue = pickString(raw['sourceUrl'], pickString(raw['repositoryUrl']));
  const tagsSource = raw['tags'];
  const tags = Array.isArray(tagsSource)
    ? tagsSource
        .map((tag) => (typeof tag === 'string' ? tag.trim() : ''))
        .filter((tag) => tag.length > 0)
    : [];
  const order = pickNumber(raw['order'], fallbackIndex);

  // 解析 homeAttributes 和 sidebarAttributes
  const homeAttributesSource = raw['homeAttributes'];
  const homeAttributes = Array.isArray(homeAttributesSource)
    ? homeAttributesSource.filter(isRecord).map((attr) => ({
        id: pickString(attr['id'], `${Date.now()}`),
        icon: pickString(attr['icon'], ''),
        label: pickString(attr['label'], ''),
        value: pickString(attr['value']),
        valueCode: pickString(attr['valueCode'], ''),
        valueApi: readProjectValueApi(attr['valueApi']),
        showInHomepage: Boolean(attr['showInHomepage']),
        showInSidebar: Boolean(attr['showInSidebar']),
        color: pickString(attr['color'], ''),
        order: pickNumber(attr['order'], 0),
      }))
    : [];

  const sidebarAttributesSource = raw['sidebarAttributes'];
  const sidebarAttributes = Array.isArray(sidebarAttributesSource)
    ? sidebarAttributesSource.filter(isRecord).map((attr) => ({
        id: pickString(attr['id'], `${Date.now()}`),
        icon: pickString(attr['icon'], ''),
        label: pickString(attr['label'], ''),
        value: pickString(attr['value']),
        valueCode: pickString(attr['valueCode'], ''),
        valueApi: readProjectValueApi(attr['valueApi']),
        showInHomepage: Boolean(attr['showInHomepage']),
        showInSidebar: Boolean(attr['showInSidebar']),
        color: pickString(attr['color'], ''),
        order: pickNumber(attr['order'], 0),
      }))
    : [];

  // 解析 screenshots 字段
  const screenshotsSource = raw['screenshots'];
  const screenshots = Array.isArray(screenshotsSource)
    ? screenshotsSource
        .filter(isRecord)
        .map((screenshot) => ({
          id: pickString(screenshot['id'], `${Date.now()}`),
          url: normalizeImageSrc(
            pickString(screenshot['url'], pickString(screenshot['src'])),
            FALLBACK_PREVIEW_IMAGE
          ),
          alt: pickString(screenshot['alt'], pickString(screenshot['name'], pickString(screenshot['description']))),
        }))
        .filter((s) => s.url !== FALLBACK_PREVIEW_IMAGE) // 过滤掉无效的截图
    : undefined;

  return {
    id: pickString(raw['id'], pickString(raw['project_id'], `${Date.now()}`)),
    name: pickString(raw['name'], '未命名项目'),
    description: pickString(raw['description'], '暂无项目描述'),
    hidden: raw['hidden'] === true,
    status,
    category: pickString(raw['category'], isRecord(raw['type']) ? pickString(raw['type']['label'], pickString(raw['type']['id'], 'general')) : pickString(raw['type'], 'general')),
    techStacks: Array.isArray(raw['techStacks']) ? raw['techStacks'].filter((value): value is string => typeof value === 'string') : undefined,
    previewImage: previewFallback,
    previewImages: previewImages.length > 0 ? previewImages : undefined,
    previewUrl: previewUrlValue || undefined,
    mobilePreviewUrl: mobilePreviewUrlValue || undefined,
    sourceUrl: sourceUrlValue || undefined,
    tags: tags.length > 0 ? tags : undefined,
    order,
    updatedAt: pickString(raw['updatedAt'], pickString(raw['updated_at'], new Date().toISOString().split('T')[0])),
    attributes,
    homeAttributes,
    sidebarAttributes,
    screenshots,
    themeColor,
  };
};

export const mapTimelineItemFromApi = (raw: unknown, fallbackUsername: string): TimelineItem => {
  if (!isRecord(raw)) {
    return {
      id: `timeline-${Date.now()}`,
      publishedAt: new Date().toISOString(),
      author: {
        name: fallbackUsername || '管理员',
        avatar: FALLBACK_AVATAR,
        username: fallbackUsername || 'admin',
      },
      project: {
        name: '未命名项目',
        logo: FALLBACK_PREVIEW_IMAGE,
        description: '暂无项目描述',
        techStack: [],
        readme: '',
        previewImages: [],
        repositoryUrl: '',
      },
      updateType: 'feature',
      changelog: '',
      likes: 0,
      comments: 0,
      isLiked: false,
    };
  }

  const author = isRecord(raw['author']) ? raw['author'] : null;
  const authorUsername = pickString(author ? author['username'] : undefined, fallbackUsername || 'admin');
  const authorName = pickString(author ? author['name'] : undefined, authorUsername || '管理员');
  const authorAvatar = pickString(author ? author['avatar'] : undefined, FALLBACK_AVATAR);

  const projectRaw = isRecord(raw['project']) ? raw['project'] : {};
  const techStackSource = projectRaw ? projectRaw['techStack'] : undefined;
  const techStack = Array.isArray(techStackSource)
    ? techStackSource.filter((item): item is string => typeof item === 'string')
    : [];
  const previewImagesSource = projectRaw ? projectRaw['previewImages'] : undefined;
  const previewImages = Array.isArray(previewImagesSource)
    ? previewImagesSource
        .filter((item): item is string => typeof item === 'string')
        .map((item) => normalizeImageSrc(item, FALLBACK_PREVIEW_IMAGE))
    : [];
  const liveUrlValue = pickString(projectRaw ? projectRaw['liveUrl'] : undefined);

  const allowedUpdateTypes: TimelineItem['updateType'][] = ['feature', 'refactor', 'new'];
  const rawUpdateType = pickString(raw['updateType'], 'feature').toLowerCase();
  const updateType = allowedUpdateTypes.includes(rawUpdateType as TimelineItem['updateType'])
    ? (rawUpdateType as TimelineItem['updateType'])
    : 'feature';

  const publishedAt = pickString(
    raw['publishedAt'],
    pickString(raw['published_at'], pickString(raw['date'], new Date().toISOString()))
  );

  const changelog = pickString(raw['changelog'], pickString(raw['content'], ''));

  return {
    id: pickString(raw['id'], `timeline-${Date.now()}`),
    publishedAt,
    author: {
      name: authorName,
      avatar: authorAvatar,
      username: authorUsername,
    },
    project: {
      name: pickString(projectRaw ? projectRaw['name'] : undefined, '未命名项目'),
      logo: normalizeImageSrc(pickString(projectRaw ? projectRaw['logo'] : undefined), FALLBACK_PREVIEW_IMAGE),
      description: pickString(projectRaw ? projectRaw['description'] : undefined, '暂无项目描述'),
      techStack,
      readme: pickString(projectRaw ? projectRaw['readme'] : undefined, ''),
      previewImages,
      repositoryUrl: pickString(projectRaw ? projectRaw['repositoryUrl'] : undefined, ''),
      liveUrl: liveUrlValue || undefined,
    },
    updateType,
    changelog,
    likes: pickNumber(raw['likes'], 0),
    comments: pickNumber(raw['comments'], 0),
    isLiked: Boolean(raw['isLiked']),
  };
};
