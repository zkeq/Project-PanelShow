'use client'

import ProjectCard from '@/components/ProjectCard'
import { Project } from '@/types/store'

interface ProjectGridProps {
  projects: Project[]
  expandedProjects: string[]
  onToggleExpand: (projectId: string) => void
  username: string
}

export default function ProjectGrid({
  projects,
  expandedProjects,
  onToggleExpand,
  username
}: ProjectGridProps) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-3 @min-[30rem]:grid-cols-2 @min-[45rem]:grid-cols-3 @min-[61rem]:grid-cols-4 sm:gap-4 lg:gap-5">
        {projects.map((project, index) => (
          <ProjectCard
            key={project.id}
            project={project}
            expandedProjects={expandedProjects}
            onToggleExpand={onToggleExpand}
            index={index}
            username={username}
          />
        ))}
      </div>
    </div>
  )
}
