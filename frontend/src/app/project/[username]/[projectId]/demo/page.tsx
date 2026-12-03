import ProjectMainDemo from './ProjectMainDemo'

export default async function ProjectMainDemoPage({ params }: {
  params: Promise<{ username: string; projectId: string }>
}) {
  const { username, projectId } = await params
  return <ProjectMainDemo username={username} projectId={projectId} />
}
