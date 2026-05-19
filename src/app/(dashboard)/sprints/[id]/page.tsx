import { createServerSupabase } from '@/lib/supabase/server';
import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Zap, Calendar, Target, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { KanbanBoard, Task } from '@/components/scrum/kanban-board';
import { cn } from '@/lib/utils';

export default async function SprintDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: sprint } = await supabase
    .from('sprints')
    .select('*, projects(name, icon, color, id)')
    .eq('id', id)
    .single();

  if (!sprint) notFound();

  const { data: tasks } = await supabase
    .from('tasks')
    .select('*, profiles!assignee_id(full_name, avatar_url)')
    .eq('sprint_id', id)
    .order('created_at', { ascending: false });

  const completedTasks = tasks?.filter(t => t.status === 'done').length || 0;
  const totalTasks = tasks?.length || 0;
  const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
  const daysLeft = sprint.end_date
    ? Math.ceil((new Date(sprint.end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
    : null;

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border bg-card/50">
        <div className="flex items-center gap-3 mb-3">
          <Link href="/sprints" className="p-1.5 hover:bg-muted rounded-lg transition-colors text-muted-foreground">
            <ArrowLeft size={16} />
          </Link>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {sprint.projects && (
              <>
                <span>{(sprint.projects as Record<string, string>).icon}</span>
                <Link href={`/projects/${(sprint.projects as Record<string, string>).id}`} className="hover:text-foreground transition-colors">
                  {(sprint.projects as Record<string, string>).name}
                </Link>
                <span>/</span>
              </>
            )}
            <span className="text-foreground font-medium">{sprint.name}</span>
          </div>
        </div>

        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
                <Zap size={20} className="text-indigo-400" />
                {sprint.name}
              </h1>
              <SprintStatusBadge status={sprint.status} />
            </div>
            {sprint.goal && (
              <p className="text-sm text-muted-foreground mt-1 max-w-2xl">{sprint.goal}</p>
            )}
          </div>

          <div className="flex items-center gap-6 text-sm">
            <div className="text-center">
              <p className="text-2xl font-bold text-foreground">{completedTasks}/{totalTasks}</p>
              <p className="text-xs text-muted-foreground">Tareas</p>
            </div>
            <div className="text-center">
              <p className="text-2xl font-bold text-foreground">{sprint.velocity_completed || 0}/{sprint.velocity_planned || 0}</p>
              <p className="text-xs text-muted-foreground">Puntos</p>
            </div>
            {daysLeft !== null && (
              <div className="text-center">
                <p className={cn('text-2xl font-bold', daysLeft < 0 ? 'text-red-400' : daysLeft <= 3 ? 'text-orange-400' : 'text-foreground')}>
                  {daysLeft < 0 ? 'Vencido' : daysLeft === 0 ? 'Hoy' : `${daysLeft}d`}
                </p>
                <p className="text-xs text-muted-foreground">Restantes</p>
              </div>
            )}
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-3">
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all"
              style={{ width: `${Math.min(100, progress)}%` }}
            />
          </div>
          <div className="flex items-center justify-between mt-1">
            <p className="text-xs text-muted-foreground">{Math.round(progress)}% completado</p>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              {sprint.start_date && (
                <span className="flex items-center gap-1">
                  <Calendar size={11} />
                  {new Date(sprint.start_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                  {' → '}
                  {sprint.end_date ? new Date(sprint.end_date).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '?'}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Risk */}
        {sprint.ai_risk_score > 0.5 && (
          <div className="mt-2 flex items-center gap-2 text-xs text-orange-400">
            <AlertTriangle size={13} />
            <span>Riesgo detectado: {Math.round(sprint.ai_risk_score * 100)}%</span>
            {sprint.ai_risk_factors?.length > 0 && (
              <span className="text-muted-foreground">· {sprint.ai_risk_factors[0]}</span>
            )}
          </div>
        )}
      </div>

      {/* Kanban Board */}
      <div className="flex-1 overflow-hidden">
        <KanbanBoard
          sprintId={id}
          projectId={sprint.project_id}
          workspaceId={sprint.workspace_id}
          tasks={(tasks || []) as unknown as Task[]}
        />
      </div>
    </div>
  );
}

function SprintStatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { label: string; className: string; dot?: boolean }> = {
    active: { label: 'Activo', className: 'bg-green-500/20 text-green-400 border-green-500/30', dot: true },
    planning: { label: 'Planificación', className: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
    completed: { label: 'Completado', className: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30' },
    cancelled: { label: 'Cancelado', className: 'bg-red-500/20 text-red-400 border-red-500/30' },
  };

  const config = statusConfig[status] || { label: status, className: 'bg-muted text-muted-foreground border-border' };

  return (
    <span className={cn('text-xs px-2 py-0.5 rounded-full border flex items-center gap-1', config.className)}>
      {config.dot && <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />}
      {config.label}
    </span>
  );
}
