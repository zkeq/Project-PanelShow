import { BookOpen, Briefcase, Layers, Phone, User } from 'lucide-react';

export const settingsSections = [
  { id: 'basic-info', label: '基本信息', icon: User, description: '管理站点名称、用户名、头像和个人简介。' },
  { id: 'about-me', label: '关于我', icon: BookOpen, description: '编辑访客在关于页面看到的介绍。' },
  { id: 'work-experience', label: '工作经历', icon: Briefcase, description: '维护工作经历与职业历程。' },
  { id: 'contact-info', label: '联系方式', icon: Phone, description: '维护邮箱、社交链接和联系资料。' },
  { id: 'tech-stacks', label: '技术栈分类', icon: Layers, description: '组织主页分类和作品归属。' },
] as const;

export type SettingsSection = (typeof settingsSections)[number]['id'];
