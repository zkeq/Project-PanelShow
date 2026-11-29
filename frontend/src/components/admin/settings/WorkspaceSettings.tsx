import { notFound } from 'next/navigation';
import { BasicInformation } from '@/components/admin/settings/BasicInformation';
import { WorkExperience } from '@/components/admin/settings/WorkExperience';
import { ContactInformation } from '@/components/admin/settings/ContactInformation';
import { AboutMe } from '@/components/admin/settings/AboutMe';
import { TechStackSettings } from '@/components/admin/settings/TechStackSettings';
import { settingsSections, type SettingsSection } from '@/components/admin/settings/settings-sections';
import { WorkspaceHeading } from '@/components/admin/WorkspaceUI';
import styles from '@/components/admin/AdminWorkspace.module.css';

const components = {
  'basic-info': BasicInformation,
  'about-me': AboutMe,
  'work-experience': WorkExperience,
  'contact-info': ContactInformation,
  'tech-stacks': TechStackSettings,
};

export function WorkspaceSettings({ section = 'basic-info' }: { section?: string }) {
  const selection = settingsSections.find(item => item.id === section);
  if (!selection) notFound();
  const Content = components[selection.id as SettingsSection];

  return <div className={styles.sectionFrame + ' ' + styles.workspaceForm}>
    <WorkspaceHeading title={selection.label} description={selection.description} />
    <Content />
  </div>;
}
