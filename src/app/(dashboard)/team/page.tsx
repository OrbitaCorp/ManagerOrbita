import { createServerSupabase } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Users, Mail, Crown, Shield, User, Activity, CheckCircle2, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';

export default async function TeamPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('workspace_id, workspaces(name, slug)')
    .eq('id', user.id)
    .single();

  const workspaceId = profile?.workspace_id;

  const [{ data: members }, { data: tasks }] = await Promise.all([
    supabase
      .from('workspace_members')
      .select('*, profiles(id, full_name, email, avatar_url, created_at)')
      .eq('workspace_id', workspaceId)
      .order('created_at', { ascending: true }),
    supabase
      .from('tasks')
      .select('assignee_id, status, story_points')
      .eq('workspace_id', workspaceId)
      .not('assignee_id', 'is', null),
  ]);

  // Build per-member stats
  const memberStats: Record<string, { total: number; done: number; inProgress: number; points: number }> = {};
  for (const task of tasks || []) {
    if (!task.assignee_id) continue;
    if (!memberStats[task.assignee_id]) {
      memberStats[task.assignee_id] = { total: 0, done: 0, inProgress: 0, points: 0 };
    }
    memberStats[task.assignee_id].total++;
    if (task.status === 'done') memberStats[task.assignee_id].done++;
    if (task.status === 'in_progress') memberStats[task.assignee_id].inProgress++;
    memberStats[task.assignee_id].points += task.story_points || 0;
  }

  const roleIcons: Record<string, React.ReactNode> = {
    owner: <Crown size={14} className="text-yellow-400" />,
    admin: <Shield size={14} className="text-indigo-400" />,
    member: <User size={14} className="text-muted-foreground" />,
    viewer: <User size={14} className="text-muted-foreground opacity-50" />,
  };

  const roleLabels: Record<string, string> = {
    owner: 'Propietario',
    admin: 'Admin',
    member: 'Miembro',
    viewer: 'Visor',
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Users size={24} className="text-indigo-400" />
            Equipo
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {members?.length || 0} miembros en {((profile?.workspaces as unknown) as Record<string, string> | null)?.name}
          </p>
        </div>
        <button className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 transition-colors">
          <Mail size={16} />
          Invitar miembro
        </button>
      </div>

      {/* Team stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Miembros', value: members?.length || 0, icon: Users, color: 'text-indigo-400' },
          { label: 'Tareas activas', value: Object.values(memberStats).reduce((s, m) => s + m.inProgress, 0), icon: Activity, color: 'text-orange-400' },
          { label: 'Completadas', value: Object.values(memberStats).reduce((s, m) => s + m.done, 0), icon: CheckCircle2, color: 'text-green-400' },
          { label: 'Story points', value: Object.values(memberStats).reduce((s, m) => s + m.points, 0), icon: Clock, color: 'text-purple-400' },
        ].map(stat => (
          <div key={stat.label} className="p-4 bg-card border border-border rounded-xl">
            <div className="flex items-center gap-2 mb-1">
              <stat.icon size={16} className={stat.color} />
              <span className="text-xs text-muted-foreground">{stat.label}</span>
            </div>
            <p className="text-2xl font-bold text-foreground">{stat.value}</p>
          </div>
        ))}
      </div>

      {/* Members list */}
      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border">
          <h2 className="font-semibold text-sm">Miembros del workspace</h2>
        </div>
        <div className="divide-y divide-border">
          {members?.map(member => {
            const memberProfile = member.profiles as Record<string, string> | null;
            const stats = memberStats[memberProfile?.id || ''] || { total: 0, done: 0, inProgress: 0, points: 0 };
            const completionRate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

            return (
              <div key={member.id} className="flex items-center gap-4 p-4 hover:bg-muted/30 transition-colors">
                {/* Avatar */}
                <div className="relative flex-shrink-0">
                  {memberProfile?.avatar_url ? (
                    <img
                      src={memberProfile.avatar_url}
                      alt={memberProfile.full_name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-semibold text-sm">
                      {memberProfile?.full_name?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-400 border-2 border-card" />
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm text-foreground truncate">{memberProfile?.full_name || 'Sin nombre'}</p>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {roleIcons[member.role]}
                      {roleLabels[member.role] || member.role}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{memberProfile?.email || ''}</p>
                </div>

                {/* Stats */}
                <div className="flex items-center gap-6 text-sm text-muted-foreground">
                  <div className="text-center">
                    <p className="font-semibold text-foreground text-base">{stats.inProgress}</p>
                    <p className="text-xs">En progreso</p>
                  </div>
                  <div className="text-center">
                    <p className="font-semibold text-foreground text-base">{stats.done}</p>
                    <p className="text-xs">Completadas</p>
                  </div>
                  <div className="text-center">
                    <p className="font-semibold text-foreground text-base">{stats.points}</p>
                    <p className="text-xs">Pts</p>
                  </div>
                  <div className="w-20">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span>{completionRate}%</span>
                    </div>
                    <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          completionRate >= 70 ? 'bg-green-500' : completionRate >= 40 ? 'bg-yellow-500' : 'bg-red-500'
                        )}
                        style={{ width: `${completionRate}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {!members?.length && (
        <div className="text-center py-16 border border-dashed border-border rounded-xl">
          <Users size={40} className="text-muted-foreground mx-auto mb-4 opacity-50" />
          <p className="text-muted-foreground">No hay miembros en el workspace</p>
        </div>
      )}
    </div>
  );
}
