import { WorkspaceSettings } from '@/components/admin/settings/WorkspaceSettings';

export default async function SettingsSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <WorkspaceSettings section={section} />;
}
