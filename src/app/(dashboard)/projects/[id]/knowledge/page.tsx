import { createServerSupabase } from '@/lib/supabase/server';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Kanban, FolderOpen } from 'lucide-react';
import { ProjectKnowledge } from '@/components/scrum/project-knowledge';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Repositorio' };

export default async function ProjectKnowledgePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: project } = await supabase
    .from('projects')
    .select('id, name, description, color, icon, workspace_id')
    .eq('id', id)
    .single();

  if (!project) notFound();

  const [{ data: entries }, { data: workspace }] = await Promise.all([
    supabase
      .from('project_knowledge')
      .select('*')
      .eq('project_id', id)
      .order('created_at', { ascending: false }),
    supabase
      .from('workspaces')
      .select('name, ai_context')
      .eq('id', project.workspace_id)
      .single(),
  ]);

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border bg-card/50 flex-shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <Link href="/projects" className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground">
            <ArrowLeft size={16} />
          </Link>
          <span className="text-sm text-muted-foreground">Proyectos</span>
          <span className="text-muted-foreground">/</span>
          <Link href={`/projects/${id}`} className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            {project.name}
          </Link>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-foreground font-medium">Repositorio</span>
        </div>

        {/* Project info + tabs */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center text-lg"
              style={{ backgroundColor: `${project.color}20` }}
            >
              {project.icon}
            </div>
            <div>
              <h1 className="text-base font-bold text-foreground">{project.name}</h1>
              {project.description && (
                <p className="text-xs text-muted-foreground">{project.description}</p>
              )}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1">
            <Link
              href={`/projects/${id}`}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md text-muted-foreground hover:text-foreground transition-colors"
            >
              <Kanban size={12} />
              Tablero
            </Link>
            <Link
              href={`/projects/${id}/knowledge`}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-background text-foreground font-medium shadow-sm"
            >
              <FolderOpen size={12} />
              Repositorio
            </Link>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <ProjectKnowledge
          projectId={id}
          workspaceId={project.workspace_id}
          initialEntries={entries || []}
          workspaceAiContext={workspace?.ai_context || ''}
        />
      </div>
    </div>
  );
}
