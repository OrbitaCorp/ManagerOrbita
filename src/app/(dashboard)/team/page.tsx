'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Mail, Crown, Shield, User, Activity, CheckCircle2, Clock, UserPlus, Search, X, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { createClientSupabase } from '@/lib/supabase/client';
import { toast } from 'sonner';

interface MemberProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
}

interface WorkspaceMember {
  id: string;
  role: string;
  profiles: MemberProfile | null;
}

interface TaskStat {
  assignee_id: string | null;
  status: string;
  story_points: number | null;
}

interface DiscoverContact {
  name: string | null;
  email: string;
  photoUrl?: string | null;
  jobTitle?: string | null;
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

export default function TeamPage() {
  const router = useRouter();
  const supabase = createClientSupabase();

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [tasks, setTasks] = useState<TaskStat[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState('');
  const [domain, setDomain] = useState('');
  const [discoverContacts, setDiscoverContacts] = useState<DiscoverContact[]>([]);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [invitingEmail, setInvitingEmail] = useState<string | null>(null);
  const [inviteInput, setInviteInput] = useState('');
  const [showInviteInput, setShowInviteInput] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadData() {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push('/login'); return; }

    const userDomain = user.email?.split('@')[1]?.toLowerCase() || '';
    setDomain(userDomain);

    // Get workspace via workspace_members
    const { data: membership } = await supabase
      .from('workspace_members')
      .select('workspace_id, workspaces(name)')
      .eq('user_id', user.id)
      .limit(1)
      .single();

    const wsId = membership?.workspace_id;
    setWorkspaceId(wsId || null);
    setWorkspaceName((membership?.workspaces as { name?: string } | null)?.name || 'Tu workspace');

    if (!wsId) { setLoading(false); return; }

    const [{ data: membersData }, { data: tasksData }] = await Promise.all([
      supabase
        .from('workspace_members')
        .select('id, role, profiles(id, full_name, email, avatar_url)')
        .eq('workspace_id', wsId)
        .order('created_at', { ascending: true }),
      supabase
        .from('tasks')
        .select('assignee_id, status, story_points')
        .eq('workspace_id', wsId)
        .not('assignee_id', 'is', null),
    ]);

    setMembers((membersData || []) as unknown as WorkspaceMember[]);
    setTasks((tasksData || []) as TaskStat[]);
    setLoading(false);
  }

  async function discoverTeam() {
    setLoadingDiscover(true);
    try {
      const res = await fetch('/api/team/discover');
      const data = await res.json();
      setDiscoverContacts(data.contacts || []);
      if ((data.contacts || []).length === 0) {
        toast.info(`No se encontraron personas con @${domain} fuera del workspace`);
      }
    } catch {
      toast.error('No se pudo buscar contactos');
    } finally {
      setLoadingDiscover(false);
    }
  }

  async function inviteMember(email: string) {
    if (!workspaceId) return;
    setInvitingEmail(email);
    try {
      const res = await fetch('/api/team/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, workspaceId }),
      });
      const data = await res.json();
      if (data.error) { toast.error(data.error); return; }

      toast.success(data.message);
      if (data.type === 'added') {
        setDiscoverContacts(prev => prev.filter(c => c.email !== email));
        loadData(); // Refresh member list
      }
    } catch {
      toast.error('Error al invitar');
    } finally {
      setInvitingEmail(null);
    }
  }

  async function inviteByEmail() {
    if (!inviteInput.trim()) return;
    await inviteMember(inviteInput.trim());
    setInviteInput('');
    setShowInviteInput(false);
  }

  // Build per-member stats
  const memberStats: Record<string, { total: number; done: number; inProgress: number; points: number }> = {};
  for (const task of tasks) {
    if (!task.assignee_id) continue;
    if (!memberStats[task.assignee_id]) {
      memberStats[task.assignee_id] = { total: 0, done: 0, inProgress: 0, points: 0 };
    }
    memberStats[task.assignee_id].total++;
    if (task.status === 'done') memberStats[task.assignee_id].done++;
    if (task.status === 'in_progress') memberStats[task.assignee_id].inProgress++;
    memberStats[task.assignee_id].points += task.story_points || 0;
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Users size={24} className="text-indigo-400" />
            Equipo
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {members.length} miembro{members.length !== 1 ? 's' : ''} en {workspaceName}
            {domain && <span className="text-indigo-400 ml-1">· @{domain}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {domain && (
            <button
              onClick={discoverTeam}
              disabled={loadingDiscover}
              className="flex items-center gap-2 px-4 py-2 border border-indigo-500/50 text-indigo-400 rounded-lg text-sm font-medium hover:bg-indigo-500/10 transition-colors disabled:opacity-60"
            >
              <Search size={16} />
              {loadingDiscover ? 'Buscando...' : `Buscar @${domain}`}
            </button>
          )}
          <button
            onClick={() => setShowInviteInput(!showInviteInput)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 transition-colors"
          >
            <Mail size={16} />
            Invitar
          </button>
        </div>
      </div>

      {/* Invite input */}
      {showInviteInput && (
        <div className="flex items-center gap-2 p-3 bg-card border border-indigo-500/30 rounded-xl">
          <Mail size={16} className="text-muted-foreground flex-shrink-0" />
          <input
            type="email"
            value={inviteInput}
            onChange={e => setInviteInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && inviteByEmail()}
            placeholder={`nombre@${domain || 'empresa.com'}`}
            autoFocus
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/50"
          />
          <button onClick={inviteByEmail} className="p-1 text-indigo-400 hover:text-indigo-300">
            <Check size={16} />
          </button>
          <button onClick={() => { setShowInviteInput(false); setInviteInput(''); }} className="p-1 text-muted-foreground hover:text-foreground">
            <X size={16} />
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Miembros', value: members.length, icon: Users, color: 'text-indigo-400' },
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
          {members.map(member => {
            const p = member.profiles;
            const stats = memberStats[p?.id || ''] || { total: 0, done: 0, inProgress: 0, points: 0 };
            const completionRate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;

            return (
              <div key={member.id} className="flex items-center gap-4 p-4 hover:bg-muted/30 transition-colors">
                <div className="relative flex-shrink-0">
                  {p?.avatar_url ? (
                    <img src={p.avatar_url} alt={p.full_name || ''} className="w-10 h-10 rounded-full object-cover" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-semibold text-sm">
                      {p?.full_name?.[0]?.toUpperCase() || '?'}
                    </div>
                  )}
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-400 border-2 border-card" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-sm text-foreground truncate">{p?.full_name || 'Sin nombre'}</p>
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      {roleIcons[member.role]}
                      {roleLabels[member.role] || member.role}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{p?.email || ''}</p>
                </div>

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
                    <div className="flex justify-between text-xs mb-1">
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

      {!members.length && (
        <div className="text-center py-16 border border-dashed border-border rounded-xl">
          <Users size={40} className="text-muted-foreground mx-auto mb-4 opacity-50" />
          <p className="text-muted-foreground">No hay miembros en el workspace</p>
        </div>
      )}

      {/* Discover from domain */}
      {discoverContacts.length > 0 && (
        <div className="bg-card border border-indigo-500/20 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-sm">Personas de @{domain}</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Estas personas tienen tu mismo dominio y no están en el workspace</p>
            </div>
            <button onClick={() => setDiscoverContacts([])} className="p-1 text-muted-foreground hover:text-foreground">
              <X size={16} />
            </button>
          </div>
          <div className="divide-y divide-border">
            {discoverContacts.map(contact => (
              <div key={contact.email} className="flex items-center gap-3 p-4 hover:bg-muted/20 transition-colors">
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500/30 to-purple-600/30 flex items-center justify-center text-indigo-300 font-semibold text-sm flex-shrink-0 overflow-hidden">
                  {contact.photoUrl ? (
                    <img src={contact.photoUrl} alt={contact.name || ''} className="w-full h-full object-cover" />
                  ) : (
                    (contact.name?.[0] || contact.email[0])?.toUpperCase()
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{contact.name || contact.email.split('@')[0]}</p>
                  <p className="text-xs text-muted-foreground truncate">{contact.email}</p>
                  {contact.jobTitle && <p className="text-xs text-indigo-400/70 truncate">{contact.jobTitle}</p>}
                </div>
                <button
                  onClick={() => inviteMember(contact.email)}
                  disabled={invitingEmail === contact.email}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 rounded-lg text-xs font-medium transition-colors disabled:opacity-60"
                >
                  <UserPlus size={13} />
                  {invitingEmail === contact.email ? 'Agregando...' : 'Agregar'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
