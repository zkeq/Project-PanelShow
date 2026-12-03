import type { TechStackConfig, TechStackResponseData } from '@/types/tech-stack'
import type { Project } from '@/types/store'
import type { TimelineItem } from '@/types/timeline'
import { resolveApiOrigin } from '@/lib/site-domain'

export const API_BASE_URL = resolveApiOrigin(process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:8007');

interface RequestOptions extends RequestInit {
  token?: string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const extractErrorMessage = (payload: unknown): string | undefined => {
  if (!isRecord(payload)) return undefined;

  if ('detail' in payload) {
    const detail = payload.detail;
    if (typeof detail === 'string') return detail;
  }

  if ('message' in payload) {
    const message = payload.message;
    if (typeof message === 'string') return message;
  }

  return undefined;
};

type ApiError = Error & { status: number; payload?: unknown };

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { token, headers, ...rest } = options;
  const requestHeaders = new Headers(headers);
  if (typeof rest.body === 'string' && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }
  if (token) requestHeaders.set('Authorization', `Bearer ${token}`);

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
  });

  const text = await response.text();
  let data: unknown = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (response.ok) throw new Error('服务返回了无法解析的响应');
    }
  }

  if (!response.ok) {
    const message = extractErrorMessage(data) ?? `请求失败 (${response.status})`;
    const error = new Error(message) as ApiError;
    error.status = response.status;
    error.payload = data;
    throw error;
  }

  return data as T;
}

export interface AgentPublication {
  project_id: string;
  url: string;
  operation: 'create' | 'update';
}

export interface PortfolioShare {
  token: string;
  project_ids: string[] | null;
  created_at: string;
}

export interface SharedPortfolio {
  username: string;
  projects: Project[];
  timeline: TimelineItem[];
  tech_stacks: TechStackResponseData;
}

export function listPortfolioShares(username: string, token: string, signal?: AbortSignal) {
  return request<{ data: PortfolioShare[] }>(`/api/admin/${encodeURIComponent(username)}/portfolio-shares`, {
    token, signal, cache: 'no-store',
  });
}

export function createPortfolioShare(username: string, token: string, projectIds: string[] | null) {
  return request<PortfolioShare>(`/api/admin/${encodeURIComponent(username)}/portfolio-shares`, {
    token, method: 'POST', body: JSON.stringify({ project_ids: projectIds }),
  });
}

export function updatePortfolioShare(username: string, token: string, shareToken: string, projectIds: string[] | null) {
  return request<PortfolioShare>(`/api/admin/${encodeURIComponent(username)}/portfolio-shares/${encodeURIComponent(shareToken)}`, {
    token, method: 'PATCH', body: JSON.stringify({ project_ids: projectIds }),
  });
}

export function revokePortfolioShare(username: string, token: string, shareToken: string) {
  return request<void>(`/api/admin/${encodeURIComponent(username)}/portfolio-shares/${encodeURIComponent(shareToken)}`, {
    token, method: 'DELETE',
  });
}

export async function getSharedPortfolio(token: string) {
  try {
    return await request<SharedPortfolio>(`/api/shares/portfolio/${encodeURIComponent(token)}`, {
      cache: 'no-store',
    });
  } catch (error) {
    if (isRecord(error) && error.status === 404) return null;
    throw error;
  }
}

export interface AgentKey {
  id: string;
  project_id: string | null;
  expires_at: number;
  status: 'ready' | 'published' | 'expired' | 'revoked';
  recoverable?: boolean;
  result: AgentPublication | null;
}

export function fetchAgentOnboarding(token: string, signal?: AbortSignal) {
  return request<{ show: boolean }>('/api/agent/onboarding', { token, signal, cache: 'no-store' });
}

export function dismissAgentOnboarding(token: string) {
  return request<void>('/api/agent/onboarding/dismiss', { method: 'POST', token });
}

export function fetchAgentKeys(token: string, signal?: AbortSignal) {
  return request<{ keys: AgentKey[]; site: string }>('/api/agent/keys', { token, signal, cache: 'no-store' });
}

export function issueAgentKey(token: string) {
  return request<{ id: string; token: string; expires_at: number; site: string }>('/api/agent/keys', {
    method: 'POST',
    token,
    body: JSON.stringify({}),
  });
}

export function revokeAgentKey(token: string, keyId: string) {
  return request<void>(`/api/agent/keys/${encodeURIComponent(keyId)}`, { method: 'DELETE', token });
}

export function fetchAgentKeySecret(token: string, keyId: string, signal?: AbortSignal) {
  return request<{ id: string; token: string }>(`/api/agent/keys/${encodeURIComponent(keyId)}/secret`, {
    token, signal, cache: 'no-store',
  });
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: {
    role: string;
    auth_type: string;
    github_id?: number;
    github_username?: string;
    tdp_id?: string;
    tdp_username?: string;
  };
}

export interface CurrentUserResponse {
  role: string;
  auth_type: string;
  bound_username?: string | null;
  github_id?: number;
  github_username?: string;
  tdp_id?: string;
  tdp_username?: string;
}

export interface BindUsernameResponse {
  message: string;
  username: string;
}

export interface GithubLoginResponse {
  auth_url: string;
}

export interface UsernameAvailabilityResponse {
  username: string;
  exists: boolean;
  is_bound: boolean;
  available: boolean;
  message: string;
}

export interface ProfileSectionResponse<T = unknown> {
  success: boolean;
  data: T;
}

export function adminLogin(username: string, password: string) {
  return request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
}

export function githubGetAuthUrl() {
  return request<GithubLoginResponse>('/api/auth/github/login');
}

export function githubExchangeCode(code: string) {
  const url = `/api/auth/github/callback?code=${encodeURIComponent(code)}`;
  return request<AuthResponse>(url);
}

export function tdpGetAuthUrl() {
  return request<GithubLoginResponse>('/api/auth/tdp/login');
}

export function fetchCurrentUser(token: string) {
  return request<CurrentUserResponse>('/api/auth/me', { token });
}

export function bindUsername(username: string, token: string) {
  return request<BindUsernameResponse>('/api/auth/bind-username', {
    method: 'POST',
    token,
    body: JSON.stringify({ username }),
  });
}

export function renameUser(username: string, newUsername: string, token: string) {
  return request<{ message: string }>(
    `/api/users/${encodeURIComponent(username)}/rename`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify({ new_username: newUsername }),
    }
  );
}

export function checkUsernameAvailability(username: string, token?: string) {
  return request<UsernameAvailabilityResponse>(
    `/api/auth/check-username/${encodeURIComponent(username)}`,
    token ? { token } : undefined
  );
}

export function getProfileSection<T = unknown>(username: string, section: string) {
  return request<ProfileSectionResponse<T>>(
    `/api/profile/${encodeURIComponent(username)}/${encodeURIComponent(section)}`
  );
}

export function updateProfileSection<T extends Record<string, unknown> | Array<unknown>>(
  username: string,
  section: string,
  data: T,
  token: string
) {
  return request<{ message: string; data: T }>(
    `/api/profile/${encodeURIComponent(username)}/${encodeURIComponent(section)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }
  );
}

export interface ProjectStatsResponse {
  success: boolean;
  data: {
    totalProjects: number;
    statusDistribution: Record<string, number>;
    activeProjects: number;
    maintainedProjects: number;
    archivedProjects: number;
    totalTimeline: number;
    thisMonthTimeline: number;
    latestProjectUpdatedAt: string | null;
    latestTimelinePublishedAt: string | null;
  };
}

export interface ProjectListResponse<T = unknown> {
  success: boolean;
  data: T;
  total: number;
}

export interface TimelineListResponse<T = unknown> {
  success: boolean;
  data: T;
  total?: number;
}

export function fetchProjectStats(username: string, token: string) {
  return request<ProjectStatsResponse>(
    `/api/projects/${encodeURIComponent(username)}/stats/overview`,
    { token }
  );
}

function fetchPortfolioList<T>(resource: 'projects' | 'tech-stacks' | 'timeline', username: string, token?: string) {
  return request<T>(
    `/api/${resource}/${encodeURIComponent(username)}${token ? '?include_hidden=true' : ''}`,
    { token, cache: 'no-store' }
  );
}

export function fetchProjects(username: string, token: string) {
  return fetchPortfolioList<ProjectListResponse>('projects', username, token);
}

export function reorderProjects(
  username: string,
  order: Array<{ id: string; order: number }>,
  token: string
) {
  return request<{ success: boolean; data: unknown }>(
    `/api/projects/${encodeURIComponent(username)}/reorder`,
    {
      method: 'POST',
      token,
      body: JSON.stringify({ order }),
    }
  );
}

export interface TechStackListResponse {
  success: boolean;
  data: TechStackResponseData;
}

export interface TechStackUpdateResponse {
  success: boolean;
  message: string;
  data: TechStackResponseData;
}

export function fetchTechStacks(username: string, token?: string) {
  return fetchPortfolioList<TechStackListResponse>('tech-stacks', username, token);
}

export function updateTechStacks(
  username: string,
  config: TechStackConfig,
  token: string
) {
  return request<TechStackUpdateResponse>(
    `/api/tech-stacks/${encodeURIComponent(username)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(config),
    }
  );
}

export interface CreateTextShareResponse {
  share_id: string;
  share_url: string;
  created_at: string;
}

export interface TextShareDetailResponse {
  share_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export function createTextShare(content: string, password: string) {
  return request<CreateTextShareResponse>('/api/shares/text', {
    method: 'POST',
    body: JSON.stringify({ content, password }),
  });
}

export function getTextShare(shareId: string) {
  return request<TextShareDetailResponse>(`/api/shares/text/${encodeURIComponent(shareId)}`);
}

export function updateTextShare(shareId: string, content: string, password: string) {
  return request<{ message: string; share_id: string; updated_at: string }>(
    `/api/shares/text/${encodeURIComponent(shareId)}`,
    {
      method: 'PUT',
      body: JSON.stringify({ content, password }),
    }
  );
}

export function fetchProjectDetail(
  username: string,
  projectId: string,
  options?: RequestOptions
) {
  return request<ProjectDetailResponse>(
    `/api/projects/${encodeURIComponent(username)}/${encodeURIComponent(projectId)}`,
    { cache: 'no-store', ...options }
  );
}

export function fetchTimeline(username: string, token: string) {
  return fetchPortfolioList<TimelineListResponse>('timeline', username, token);
}

export function createTimeline(
  username: string,
  data: Record<string, unknown>,
  token: string
) {
  return request<{ message: string; data: Record<string, unknown> }>(
    `/api/timeline/${encodeURIComponent(username)}`,
    {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }
  );
}

export function updateTimeline(
  username: string,
  timelineId: string,
  data: Record<string, unknown>,
  token: string
) {
  return request<{ message: string; data: Record<string, unknown> }>(
    `/api/timeline/${encodeURIComponent(username)}/${encodeURIComponent(timelineId)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }
  );
}

export interface GithubSyncResponse {
  success: boolean;
  message: string;
  data: Record<string, unknown>;
  github_user: Record<string, unknown>;
  total_stars: number;
}

export function syncGithubProfile(username: string, githubUsername: string, token: string) {
  return request<GithubSyncResponse>(
    `/api/profile/${encodeURIComponent(username)}/github-sync`,
    {
      method: 'POST',
      token,
      body: JSON.stringify({ github_username: githubUsername }),
    }
  );
}

export interface UploadImageResponse {
  success: boolean;
  filename: string;
  url: string;
  content_type: string;
  size: number;
}

export interface UploadShareImageResponse {
  success: boolean;
  filename: string;
  url: string;
  local_url?: string;
  content_type: string;
  size: number;
}

export async function uploadImage(
  username: string,
  file: File,
  token: string,
  category = 'images'
): Promise<UploadImageResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(
    `${API_BASE_URL}/api/uploads/${encodeURIComponent(username)}/images?category=${encodeURIComponent(category)}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    }
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `上传失败 (${response.status})`);
  }

  const data = (await response.json()) as UploadImageResponse;
  const normalizedUrl =
    typeof data.url === 'string' && data.url.startsWith('/')
      ? `${API_BASE_URL.replace(/\/+$/, '')}/${data.url.replace(/^\/+/, '')}`
      : data.url;

  return {
    ...data,
    url: normalizedUrl,
  };
}

export async function uploadShareImage(file: File): Promise<UploadShareImageResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch(`${API_BASE_URL}/api/shares/text/images`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `上传失败 (${response.status})`);
  }

  const data = (await response.json()) as UploadShareImageResponse;
  const normalizedUrl =
    typeof data.url === 'string' && data.url.startsWith('/')
      ? `${API_BASE_URL.replace(/\/+$/, '')}/${data.url.replace(/^\/+/, '')}`
      : data.url;

  return {
    ...data,
    url: normalizedUrl,
  };
}

export interface SettingsResponse<T = unknown> {
  success: boolean;
  data: T;
}

export function fetchSettings<T>(username: string, settingType: string, token: string) {
  return request<SettingsResponse<T>>(
    `/api/settings/${encodeURIComponent(username)}/${encodeURIComponent(settingType)}`,
    { token }
  );
}

export function updateSettings<T>(
  username: string,
  settingType: string,
  data: T,
  token: string
) {
  return request<{ message: string; data: T }>(
    `/api/settings/${encodeURIComponent(username)}/${encodeURIComponent(settingType)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }
  );
}

export interface CreateProjectResponse<T = Record<string, unknown>> {
  message: string;
  data: T;
}

export function createProject<T extends Record<string, unknown>>(
  username: string,
  project: T,
  token: string
) {
  return request<CreateProjectResponse<T>>(
    `/api/projects/${encodeURIComponent(username)}`,
    {
      method: 'POST',
      token,
      body: JSON.stringify(project),
    }
  );
}

export interface ProjectDetailResponse<T = Record<string, unknown>> {
  success: boolean;
  data: T;
}

export function fetchProject<T = Record<string, unknown>>(
  username: string,
  projectId: string,
  token: string
) {
  return request<ProjectDetailResponse<T>>(
    `/api/projects/${encodeURIComponent(username)}/${encodeURIComponent(projectId)}`,
    { token, cache: 'no-store' }
  );
}

export function updateProject<T extends Record<string, unknown>>(
  username: string,
  projectId: string,
  project: T,
  token: string
) {
  return request<{ message: string; data: T }>(
    `/api/projects/${encodeURIComponent(username)}/${encodeURIComponent(projectId)}`,
    {
      method: 'PUT',
      token,
      body: JSON.stringify(project),
    }
  );
}

export function deleteProject(
  username: string,
  projectId: string,
  token: string
) {
  return request<{ message: string }>(
    `/api/projects/${encodeURIComponent(username)}/${encodeURIComponent(projectId)}`,
    {
      method: 'DELETE',
      token,
    }
  );
}

export function deleteTimeline(
  username: string,
  timelineId: string,
  token: string
) {
  return request<{ message: string }>(
    `/api/timeline/${encodeURIComponent(username)}/${encodeURIComponent(timelineId)}`,
    {
      method: 'DELETE',
      token,
    }
  );
}

// ==================== JS 代码执行 ====================

export interface ExecuteJsResponse {
  success: boolean;
  result: unknown;
  cached?: boolean;
  cached_at?: string;
}

export function executeJsCode(code: string) {
  return request<ExecuteJsResponse>('/api/execute-js', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

// Profile API
export interface ProfileResponse {
  success: boolean;
  data: {
    username?: string;
    name?: string;
    title?: string;
    email?: string;
    github?: string;
    website?: string;
    bio?: string;
    avatar?: string;
    github_username?: string;
    github_followers?: number;
    github_following?: number;
    github_total_stars?: number;
    github_public_repos?: number;
    github_company?: string;
    github_location?: string;
    github_blog?: string;
    github_bio?: string;
    location?: string;
    [key: string]: unknown;
  };
}

export interface UsersResponse {
  success: boolean;
  data: Record<string, {
    username: string;
    name: string;
    avatar: string;
    bio: string;
    location?: string;
    website?: string;
    githubUrl?: string;
    twitterUrl?: string;
  }>;
}

export interface ExperiencesResponse {
  success: boolean;
  data: Array<{
    id: string;
    title: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
    period: string;
    responsibilities: string[];
  }>;
}

export interface QuickLinksResponse {
  success: boolean;
  data: Array<{
    id: string;
    name: string;
    url: string;
    icon: string;
    description: string;
  }>;
}

export function getProfile(username: string) {
  return request<ProfileResponse>(`/api/profile/${username}/profile`);
}

export function getUsers(username: string) {
  return request<UsersResponse>(`/api/profile/${username}/users`);
}

export function getExperiences(username: string) {
  return request<ExperiencesResponse>(`/api/profile/${username}/experiences`);
}

export function getQuickLinks(username: string) {
  return request<QuickLinksResponse>(`/api/profile/${username}/quickLinks`);
}

// 检查用户名可用性
export interface CheckUsernameResponse {
  username: string;
  exists: boolean;
  is_bound: boolean;
  available: boolean;
  message: string;
}

export function checkUsername(username: string) {
  return request<CheckUsernameResponse>(`/api/auth/check-username/${username}`);
}

// 时间线点赞
export interface LikeTimelineResponse {
  success: boolean;
  message: string;
  data: {
    likes: number;
    isLiked: boolean;
  };
}

export function likeTimeline(username: string, timelineId: string) {
  return request<LikeTimelineResponse>(`/api/timeline/${username}/${timelineId}/like`, {
    method: 'POST'
  });
}


export interface WorkspaceMedia {
  id: string;
  name: string;
  url: string;
  content_type: string;
  size: number;
  category: string;
  created_at: string;
  archived: boolean;
}

export interface WorkspaceActivity {
  id: number;
  kind: 'project' | 'timeline' | 'media' | 'settings';
  action: string;
  label: string;
  source: 'dashboard' | 'agent';
  created_at: string;
}

interface WorkspacePage<T> { data: T[]; next: number | null }

function workspacePath(username: string) {
  return '/api/admin/' + encodeURIComponent(username);
}

export function fetchWorkspaceActivity(username: string, token: string,
  options: { kind?: WorkspaceActivity['kind']; before?: number; limit?: number; signal?: AbortSignal } = {}) {
  const params = new URLSearchParams();
  if (options.kind) params.set('kind', options.kind);
  if (options.before) params.set('before', String(options.before));
  if (options.limit) params.set('limit', String(options.limit));
  return request<WorkspacePage<WorkspaceActivity>>(workspacePath(username) + '/activity?' + params, { token, signal: options.signal, cache: 'no-store' });
}

export function fetchWorkspaceMedia(username: string, token: string,
  options: { archived: boolean; query: string; offset?: number; signal?: AbortSignal }) {
  const params = new URLSearchParams({ archived: String(options.archived), q: options.query });
  if (options.offset) params.set('offset', String(options.offset));
  return request<WorkspacePage<WorkspaceMedia>>(workspacePath(username) + '/media?' + params, { token, signal: options.signal, cache: 'no-store' });
}

export function updateWorkspaceMedia(username: string, token: string, id: string,
  fields: { name?: string; archived?: boolean }) {
  return request<{ data: WorkspaceMedia }>(workspacePath(username) + '/media/' + encodeURIComponent(id),
    { token, method: 'PATCH', body: JSON.stringify(fields) });
}

export function deleteWorkspaceMedia(username: string, token: string, id: string) {
  return request<void>(workspacePath(username) + '/media/' + encodeURIComponent(id), { token, method: 'DELETE' });
}

export async function uploadWorkspaceMedia(username: string, token: string, file: File) {
  const path = workspacePath(username) + '/media';
  const reservation = await request<{ asset_id: string; upload: { url: string; headers: Record<string, string>; local: boolean } }>(path,
    { token, method: 'POST', body: JSON.stringify({ name: file.name, size: file.size, content_type: file.type }) });
  const { asset_id, upload } = reservation;
  if (upload.local) return request<{ data: WorkspaceMedia }>(upload.url, { token, method: 'PUT', body: file });
  const headers = new Headers(upload.headers);
  // The browser supplies the exact Blob length used to sign the COS request.
  headers.delete('Content-Length');
  const response = await fetch(upload.url, { method: 'PUT', headers, body: file });
  if (!response.ok) throw new Error('COS 上传失败（' + response.status + '）');
  return request<{ data: WorkspaceMedia }>(path + '/' + encodeURIComponent(asset_id) + '/complete', { token, method: 'POST' });
}

export function resolveUploadedAssetUrl(url: string) {
  return url.startsWith('/uploads/') ? API_BASE_URL + url : url;
}
