import ProjectDetail from './ProjectDetail'

export default async function ProjectDetailPage({ params }: {
  params: Promise<{ username: string; projectId: string }>
}) {
  const { username, projectId } = await params
  return <ProjectDetail username={username} projectId={projectId} />
}
