import ProjectFeatureDemo from './ProjectFeatureDemo'

export default async function ProjectFeatureDemoPage({ params }: {
  params: Promise<{ username: string; projectId: string; demoId: string }>
}) {
  const { username, projectId, demoId } = await params
  return <ProjectFeatureDemo username={username} projectId={projectId} demoId={demoId} />
}
