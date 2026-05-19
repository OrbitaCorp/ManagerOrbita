import { createServerSupabase } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Zap, Plus, Calendar, Target, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

export default async function SprintsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('workspace_id')
    .eq('id', user.id)
    .single();

  const workspaceId = profile?.workspace_id;

  const { data: sprints } = await supabase
    .from('sprints')
    .select('*, projects(name, icon, color)')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false })
    .limit(50);

  const active = sprints?.filter(s => s.status === 'active') || [];
  const planning = sprints?.filter(s => s.status === 'planning') || [];
  const completed = sprints?.filter(s => s.status === 'completed') || [];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Zap size={24} className="text-indigo-400" />
            Sprints
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Gestiona todos los sprints de tus proyectos</p>
        </div>
        <Link
          href="/projects"
          className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 transition-colors"
        >
          <Plus size={16} />
          Nuevo Sprint
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Activos', count: active.length, color: 'text-green-400', bg: 'bg-green-500/10' },
          { label: 'Planificación', count: planning.length, color: 'text-yellow-400', bg: 'bg-yellow-500/10' },
          { label: 'Completados', count: completed.length, color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
        ].map(stat => (
          <div key={stat.label} className={cn('p-4 rounded-xl border border-border', stat.bg)}>
            <p className={cn('text-2xl font-bold', stat.color)}>{stat.count}</p>
            <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Active Sprints */}
      {active.length > 0 && (
        <section>
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            Activos
          </h2>
          <div className="grid gap-3">
            {active.map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </section>
      )}

      {/* Planning Sprints */}
      {planning.length > 0 && (
        <section>
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <Clock size={14} className="text-yellow-400" />
            En planificación
          </h2>
          <div className="grid gap-3">
            {planning.map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </section>
      )}

      {/* Completed Sprints */}
      {completed.length > 0 && (
        <section>
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider mb-3 flex items-center gap-2">
            <CheckCircle2 size={14} className="text-indigo-400" />
            Completados
          </h2>
          <div className="grid gap-3">
            {completed.slice(0, 10).map(sprint => (
              <SprintCard key={sprint.id} sprint={sprint} />
            ))}
          </div>
        </section>
      )}

      {!sprints?.length && (
        <div className="text-center py-20 border border-dashed border-border rounded-xl">
          <Zap size={40} className="text-muted-foreground mx-auto mb-4 opacity-50" />
          <p className="text-muted-foreground">No hay sprints aún</p>
          <p className="text-sm text-muted-foreground mt-1">Crea un proyecto y un sprint para comenzar</p>
          <Link href="/projects" className="inline-flex items-center gap-2 mt-4 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm">
            <Plus size={16} /> Ir a Proyectos
          </Link>
        </div>
      )}
    </div>
  );
}

function SprintCard({ sprint }: { sprint: Record<string, unknown> }) {
  const project = sprint.projects as Record<string, string> | null;
  const velocityPlanned = (sprint.velocity_planned as number) || 0;
  const velocityCompleted = (sprint.velocity_completed as number) || 0;
  const progress = velocityPlanned > 0 ? (velocityCompleted / velocityPlanned) * 100 : 0;
  const riskScore = (sprint.ai_risk_score as number) || 0;

  const statusColors: Record<string, string> = {
    active: 'bg-green-500/20 text-green-400 border-green-500/30',
    planning: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    completed: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30',
    cancelled: 'bg-red-500/20 text-red-400 border-red-500/30',
  };

  return (
    <Link href={`/sprints/${sprint.id as string}`}>
      <div className="p-4 bg-card border border-border rounded-xl hover:border-indigo-500/50 transition-all group">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {project && (
              <span className="text-lg flex-shrink-0">{project.icon}</span>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-foreground truncate group-hover:text-indigo-400 transition-colors">
                  {sprint.name as string}
                </h3>
                <span className={cn('text-xs px-2 py-0.5 rounded-full border', statusColors[sprint.status as string] || '')}>
                  {sprint.status as string}
                </span>
              </div>
              {(sprint.goal as string | null) && (
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{sprint.goal as string}</p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4 flex-shrink-0 text-xs text-muted-foreground">
            {riskScore > 0.5 && (
              <span className="flex items-center gap-1 text-orange-400">
                <AlertTriangle size={12} />
                Riesgo {Math.round(riskScore * 100)}%
              </span>
            )}
            <span className="flex items-center gap-1">
              <Target size={12} />
              {velocityCompleted}/{velocityPlanned} pts
            </span>
            <span className="flex items-center gap-1">
              <Calendar size={12} />
              {sprint.end_date ? new Date(sprint.end_date as string).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : '—'}
            </span>
          </div>
        </div>
        {velocityPlanned > 0 && (
          <div className="mt-3">
            <div className="h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all"
                style={{ width: `${Math.min(100, progress)}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">{Math.round(progress)}% completado</p>
          </div>
        )}
      </div>
    </Link>
  );
}
