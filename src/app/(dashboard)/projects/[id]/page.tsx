import { createServerSupabase } from '@/lib/supabase/server';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Zap, Plus, Users, BarChart3, Kanban, FolderOpen } from 'lucide-react';
import { KanbanBoard, Task } from '@/components/scrum/kanban-board';
import { cn } from '@/lib/utils';

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: project } = await supabase
    .from('projects')
    .select('*')
    .eq('id', id)
    .single();

  if (!project) notFound();

  const [{ data: activeSprint }, { data: tasks }, { data: members }, { data: sprints }] = await Promise.all([
    supabase.from('sprints').select('*').eq('project_id', id).eq('status', 'active').single(),
    supabase.from('tasks').select('*, profiles!assignee_id(full_name, avatar_url)')
      .eq('project_id', id).order('created_at', { ascending: false }),
    supabase.from('project_members').select('profiles(id, full_name, avatar_url)').eq('project_id', id),
    supabase.from('sprints').select('id, name, status, velocity_planned, velocity_completed')
      .eq('project_id', id).order('sprint_number', { ascending: false }).limit(5),
  ]);

  const sprintTasks = activeSprint ? tasks?.filter(t => t.sprint_id === activeSprint.id) || [] : [];
  const backlogTasks = tasks?.filter(t => !t.sprint_id) || [];
  const flatMembers = (members?.map(m => m.profiles).flat().filter(Boolean) as unknown as Array<{ id: string; full_name: string; avatar_url?: string }>) || [];

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border bg-card/50">
        <div className="flex items-center gap-3 mb-3">
          <Link href="/projects" className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground">
            <ArrowLeft size={16} />
          </Link>
          <span className="text-sm text-muted-foreground">Proyectos</span>
          <span className="text-muted-foreground">/</span>
          <span className="text-sm text-foreground font-medium">{project.name}</span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
              style={{ backgroundColor: `${project.color}20` }}
            >
              {project.icon}
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">{project.name}</h1>
              {project.description && (
                <p className="text-sm text-muted-foreground">{project.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Users size={14} />
              <span>{flatMembers.length} miembros</span>
            </div>
            {sprints && sprints.length > 0 && (
              <div className="flex items-center gap-2">
                <select className="text-sm bg-muted border border-border rounded-lg px-3 py-1.5 text-foreground">
                  {sprints.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
                <Link href={`/sprints/${activeSprint?.id || sprints[0]?.id}`} className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300">
                  <BarChart3 size={13} />
                  Ver sprint
                </Link>
              </div>
            )}
            {/* Tabs */}
            <div className="flex items-center gap-1 bg-muted/50 rounded-lg p-1">
              <Link
                href={`/projects/${id}`}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-background text-foreground font-medium shadow-sm"
              >
                <Kanban size={12} />
                Tablero
              </Link>
              <Link
                href={`/projects/${id}/knowledge`}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md text-muted-foreground hover:text-foreground transition-colors"
              >
                <FolderOpen size={12} />
                Repositorio
              </Link>
            </div>
            <Link
              href={`/projects/${id}/settings`}
              className="px-3 py-1.5 text-sm border border-border rounded-lg hover:bg-muted transition-colors text-muted-foreground"
            >
              Configurar
            </Link>
          </div>
        </div>

        {/* Sprint info */}
        {activeSprint && (
          <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
              <span className="text-green-400 font-medium">{activeSprint.name}</span>
            </span>
            <span>{activeSprint.velocity_completed || 0}/{activeSprint.velocity_planned || 0} pts</span>
            {activeSprint.end_date && (
              <span>Termina: {new Date(activeSprint.end_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}</span>
            )}
          </div>
        )}
      </div>

      {/* Kanban */}
      <div className="flex-1 overflow-hidden">
        <KanbanBoard
          sprintId={activeSprint?.id || ''}
          projectId={id}
          workspaceId={project.workspace_id}
          tasks={(activeSprint ? sprintTasks : backlogTasks) as unknown as Task[]}
        />
      </div>
    </div>
  );
}
