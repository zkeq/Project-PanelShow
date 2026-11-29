import type { WorkspaceActivity } from '@/lib/api';

export const activityKinds = {
  project: '作品', timeline: '动态', media: '媒体', settings: '设置',
} satisfies Record<WorkspaceActivity['kind'], string>;

const actions: Record<string, string> = {
  create: '新建', update: '更新', delete: '删除', reorder: '调整', upload: '上传', archive: '归档', restore: '恢复', rename: '重命名',
};
const labels: Record<string, string> = {
  profile: '基本资料', users: '作者信息', experiences: '工作经历', quickLinks: '快捷链接',
  about: '关于我', aboutMe: '关于我', contact: '联系方式', techStacks: '技术栈分类',
};

export function describeActivity(activity: WorkspaceActivity) {
  return [actions[activity.action] || activity.action, labels[activity.label] || activity.label || activityKinds[activity.kind]].join(' ');
}

export function formatWorkspaceDate(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '时间未知';
  return new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}
