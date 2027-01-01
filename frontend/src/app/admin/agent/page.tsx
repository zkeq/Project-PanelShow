import { AgentPublishingPage } from "@/components/admin/AgentPublishing";

export default async function AgentPage({
  searchParams,
}: {
  searchParams: Promise<{ project?: string | string[]; mode?: string | string[] }>;
}) {
  const { project, mode } = await searchParams;
  return <AgentPublishingPage projectId={typeof project === "string" && project ? project : null} create={mode === "create"} />;
}
