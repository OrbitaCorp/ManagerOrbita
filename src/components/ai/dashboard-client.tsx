'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useChat } from 'ai/react';
import type { Message, ToolInvocation } from 'ai';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sparkles, Zap, Video, CheckCircle2, Clock, AlertTriangle,
  ArrowRight, Bot, BarChart3, Plus, RefreshCw, Target,
  Bell, Shield, Database, User, X, CheckCheck, Send,
  ExternalLink,
} from 'lucide-react';
import { formatRelative, getPriorityBg, getStatusColor, cn } from '@/lib/utils';

interface DashboardProps {
  user: Record<string, unknown> | null;
  workspace: Record<string, unknown> | null;
  activeSprints: Record<string, unknown>[];
  myTasks: Record<string, unknown>[];
  upcomingMeetings: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
}

const AI_QUICK_ACTIONS = [
  { label: 'Crear sprint', command: 'Quiero crear un sprint. ¿En qué proyecto y con qué objetivo?', icon: Zap, color: 'text-indigo-400' },
  { label: 'Detectar blockers', command: 'Detecta los blockers del sprint actual', icon: AlertTriangle, color: 'text-orange-400' },
  { label: 'Resumen del día', command: 'Dame el resumen del daily standup de hoy', icon: BarChart3, color: 'text-green-400' },
  { label: 'Agendar daily', command: 'Quiero agendar un daily standup. ¿Para qué fecha y hora?', icon: Video, color: 'text-blue-400' },
];

// Mini tool status pill for dashboard chat
function MiniToolPill({ inv }: { inv: ToolInvocation }) {
  const done = inv.state === 'result';
  const err = done && !!(inv as { result?: Record<string, unknown> }).result?.error;
  const labels: Record<string, string> = {
    createSprint: 'Sprint', createTask: 'Tarea', assignTask: 'Asignación',
    moveTask: 'Moviendo', detectBlockers: 'Blockers', generateDailySummary: 'Daily',
    calculateVelocity: 'Velocidad', detectRisk: 'Riesgo', detectBurnout: 'Burnout',
    createMeeting: 'Reunión', cancelMeeting: 'Cancelando', saveToKnowledge: 'Repositorio',
    sendEmail: 'Email',
  };
  return (
    <span className={cn(
      'inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border',
      err ? 'border-red-500/30 text-red-400' :
      done ? 'border-green-500/30 text-green-400' :
      'border-indigo-500/30 text-indigo-400 animate-pulse'
    )}>
      {!done && <RefreshCw size={8} className="animate-spin" />}
      {done && !err && <CheckCircle2 size={8} />}
      {labels[inv.toolName] ?? inv.toolName}
    </span>
  );
}

const NOTIF_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string }> = {
  sprint_created:  { icon: <Zap size={14} />,          color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
  task_created:    { icon: <Plus size={14} />,          color: 'text-blue-400',   bg: 'bg-blue-500/10' },
  task_assigned:   { icon: <User size={14} />,          color: 'text-purple-400', bg: 'bg-purple-500/10' },
  blocker_detected:{ icon: <AlertTriangle size={14} />, color: 'text-orange-400', bg: 'bg-orange-500/10' },
  meeting_created: { icon: <Video size={14} />,         color: 'text-blue-400',   bg: 'bg-blue-500/10' },
  meeting_cancelled:{ icon: <X size={14} />,            color: 'text-red-400',    bg: 'bg-red-500/10' },
  risk_detected:   { icon: <Shield size={14} />,        color: 'text-red-400',    bg: 'bg-red-500/10' },
  knowledge_saved: { icon: <Database size={14} />,      color: 'text-emerald-400',bg: 'bg-emerald-500/10' },
  ai_action:       { icon: <Bot size={14} />,           color: 'text-indigo-400', bg: 'bg-indigo-500/10' },
};

export function DashboardClient({ user, workspace, activeSprints, myTasks, upcomingMeetings, notifications: initialNotifications }: DashboardProps) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [markingRead, setMarkingRead] = useState(false);

  const { messages, input, handleInputChange, handleSubmit, isLoading, append, setMessages } = useChat({
    api: '/api/ai/chat',
    body: { workspaceId: workspace?.id as string },
  });

  const userName = (user?.full_name as string)?.split(' ')[0] || 'Usuario';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const sendQuick = (command: string) => {
    append({ role: 'user', content: command });
  };

  const markAllRead = async () => {
    setMarkingRead(true);
    try {
      await fetch('/api/notifications', { method: 'PATCH' });
      setNotifications([]);
    } catch { /* ignore */ } finally { setMarkingRead(false); }
  };

  const dismissOne = async (id: string) => {
    try {
      await fetch(`/api/notifications/${id}`, { method: 'PATCH' });
      setNotifications(prev => prev.filter(n => (n.id as string) !== id));
    } catch { /* ignore */ }
  };

  const tasksByStatus = myTasks.reduce<Record<string, number>>((acc, t) => {
    const s = t.status as string;
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {greeting}, {userName} 👋
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {new Date().toLocaleDateString('es', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            {workspace && ` · ${workspace.name as string}`}
          </p>
        </div>
        <Link href="/chat" className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
          <Bot size={16} />
          Chat con IA
        </Link>
      </div>

      {/* Metrics Overview */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Mis tareas', value: myTasks.length, sub: `${tasksByStatus.in_progress || 0} en progreso`, icon: CheckCircle2, color: 'text-indigo-500', bg: 'bg-indigo-50 dark:bg-indigo-950/30' },
          { label: 'Sprints activos', value: activeSprints.length, sub: 'proyectos en curso', icon: Zap, color: 'text-green-500', bg: 'bg-green-50 dark:bg-green-950/30' },
          { label: 'Reuniones hoy', value: upcomingMeetings.filter(m => {
            const d = new Date(m.scheduled_start as string);
            const today = new Date();
            return d.toDateString() === today.toDateString();
          }).length, sub: 'programadas', icon: Video, color: 'text-blue-500', bg: 'bg-blue-50 dark:bg-blue-950/30' },
          { label: 'Notificaciones', value: notifications.filter(n => !n.is_read).length, sub: notifications.length > 0 ? 'sin leer' : 'al día', icon: Bell, color: notifications.length > 0 ? 'text-orange-500' : 'text-muted-foreground', bg: notifications.length > 0 ? 'bg-orange-50 dark:bg-orange-950/30' : 'bg-muted/30' },
        ].map(({ label, value, sub, icon: Icon, color, bg }) => (
          <div key={label} className="metric-card">
            <div className={cn('w-10 h-10 rounded-lg flex items-center justify-center mb-3', bg)}>
              <Icon size={20} className={color} />
            </div>
            <div className="text-2xl font-bold text-foreground">{value}</div>
            <div className="text-sm font-medium text-foreground mt-0.5">{label}</div>
            <div className="text-xs text-muted-foreground">{sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* AI Command Center — mini chat real con tool use */}
        <div className="lg:col-span-2 bg-card border border-border rounded-xl overflow-hidden flex flex-col" style={{ minHeight: '320px', maxHeight: '420px' }}>
          <div className="bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border-b border-border px-4 py-3 flex items-center justify-between flex-shrink-0">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <Sparkles size={14} className="text-indigo-400" />
              <span className="font-semibold text-sm">Orbi — Chat rápido</span>
            </div>
            <div className="flex items-center gap-2">
              {messages.length > 0 && (
                <button onClick={() => setMessages([])} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
                  Limpiar
                </button>
              )}
              <Link href="/chat" className="flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
                Chat completo <ExternalLink size={11} />
              </Link>
            </div>
          </div>

          {/* Quick action chips */}
          <div className="px-3 pt-2.5 pb-0 flex gap-1.5 flex-wrap flex-shrink-0">
            {AI_QUICK_ACTIONS.map(({ label, command, icon: Icon, color }) => (
              <button
                key={label}
                onClick={() => sendQuick(command)}
                disabled={isLoading}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border hover:bg-muted/60 hover:border-indigo-500/40 transition-all text-xs text-muted-foreground hover:text-foreground disabled:opacity-40 flex-shrink-0"
              >
                <Icon size={11} className={color} />
                {label}
              </button>
            ))}
          </div>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto scrollbar-thin px-3 py-2 space-y-2 min-h-0">
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center h-full text-center py-4">
                <Bot size={22} className="text-muted-foreground mb-2" />
                <p className="text-xs text-muted-foreground">
                  Hacé click en una acción rápida o escribí tu consulta.<br />
                  Orbi tiene acceso a todos tus proyectos y puede ejecutar acciones reales.
                </p>
              </div>
            )}
            {messages.map((msg: Message) => {
              const isAI = msg.role === 'assistant';
              return (
                <div key={msg.id} className={cn('flex gap-2', isAI ? '' : 'flex-row-reverse')}>
                  <div className={cn(
                    'w-5 h-5 rounded-md flex items-center justify-center flex-shrink-0 mt-0.5 text-white text-[10px]',
                    isAI ? 'bg-gradient-to-br from-indigo-500 to-purple-600' : 'bg-slate-600'
                  )}>
                    {isAI ? <Bot size={10} /> : <User size={10} />}
                  </div>
                  <div className={cn('max-w-[85%] space-y-1', isAI ? '' : 'items-end flex flex-col')}>
                    {isAI && msg.toolInvocations && msg.toolInvocations.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {msg.toolInvocations.map((inv: ToolInvocation) => (
                          <MiniToolPill key={inv.toolCallId} inv={inv} />
                        ))}
                      </div>
                    )}
                    {msg.content && (
                      <div className={cn(
                        'rounded-xl px-3 py-2 text-xs leading-relaxed',
                        isAI ? 'bg-muted text-foreground rounded-tl-sm' : 'bg-indigo-500 text-white rounded-tr-sm'
                      )}>
                        {isAI ? (
                          <ReactMarkdown
                            remarkPlugins={[remarkGfm]}
                            className="prose prose-xs dark:prose-invert max-w-none prose-p:my-0.5 prose-headings:my-1 prose-li:my-0 prose-code:text-indigo-400"
                          >
                            {msg.content}
                          </ReactMarkdown>
                        ) : (
                          <p>{msg.content}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            {isLoading && (
              <div className="flex gap-2">
                <div className="w-5 h-5 rounded-md bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                  <Bot size={10} className="text-white" />
                </div>
                <div className="bg-muted rounded-xl rounded-tl-sm px-3 py-2">
                  <div className="flex gap-1">
                    {[0,150,300].map(d => (
                      <div key={d} className="w-1 h-1 rounded-full bg-indigo-400 animate-bounce" style={{ animationDelay: `${d}ms` }} />
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="px-3 pb-3 pt-2 border-t border-border flex gap-2 flex-shrink-0">
            <input
              value={input}
              onChange={handleInputChange}
              placeholder="Preguntale algo a Orbi..."
              disabled={isLoading}
              className="flex-1 px-3 py-2 bg-muted/50 border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="p-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg hover:opacity-90 disabled:opacity-40 transition-opacity"
            >
              {isLoading ? <RefreshCw size={12} className="animate-spin" /> : <Send size={12} />}
            </button>
          </form>
        </div>

        {/* Upcoming Meetings */}
        <div className="bg-card border border-border rounded-xl">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Video size={16} className="text-blue-400" />
              Próximas reuniones
            </h2>
            <Link href="/meetings" className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
              Ver todas <ArrowRight size={12} />
            </Link>
          </div>
          <div className="p-3 space-y-2">
            {upcomingMeetings.length === 0 ? (
              <div className="text-center py-6">
                <Video size={24} className="text-muted-foreground mx-auto mb-2" />
                <p className="text-sm text-muted-foreground">Sin reuniones programadas</p>
                <Link href="/meetings" className="text-xs text-indigo-500 hover:underline mt-1 block">
                  + Programar reunión
                </Link>
              </div>
            ) : upcomingMeetings.slice(0, 4).map(meeting => (
              <Link key={meeting.id as string} href={`/meetings/${meeting.id}`}>
                <div className="p-2.5 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer">
                  <div className="text-sm font-medium text-foreground truncate">{meeting.title as string}</div>
                  <div className="flex items-center gap-2 mt-1">
                    <Clock size={11} className="text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">
                      {new Date(meeting.scheduled_start as string).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                      {' · '}
                      {new Date(meeting.scheduled_start as string).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                  {(meeting.google_meet_url as string | null) && (
                    <div className="text-xs text-green-500 mt-1 flex items-center gap-1">
                      <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                      Google Meet
                    </div>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* My Tasks */}
      <div className="bg-card border border-border rounded-xl">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <Target size={16} className="text-purple-400" />
            Mis tareas activas
          </h2>
          <Link href="/projects" className="text-xs text-indigo-500 hover:underline flex items-center gap-1">
            Ver todas <ArrowRight size={12} />
          </Link>
        </div>
        <div className="divide-y divide-border">
          {myTasks.length === 0 ? (
            <div className="text-center py-8">
              <CheckCircle2 size={24} className="text-green-400 mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">¡Sin tareas pendientes!</p>
            </div>
          ) : myTasks.slice(0, 6).map(task => (
            <div key={task.id as string} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors">
              <div className={cn('text-xs px-2 py-0.5 rounded-full font-medium', getPriorityBg(task.priority as string))}>
                {task.priority as string}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground truncate">{task.title as string}</p>
                <p className="text-xs text-muted-foreground">
                  {(task.projects as { name: string })?.name} · {(task.sprints as { name: string })?.name || 'Backlog'}
                </p>
              </div>
              <div className={cn('text-xs px-2 py-0.5 rounded-full', getStatusColor(task.status as string))}>
                {(task.status as string).replace('_', ' ')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Notifications Panel — only shown when there are unread */}
      {notifications.length > 0 && (
        <div className="bg-card border border-border rounded-xl">
          <div className="p-4 border-b border-border flex items-center justify-between">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Bell size={16} className="text-orange-400" />
              Notificaciones
              <span className="bg-orange-500 text-white text-xs rounded-full px-1.5 py-0.5 min-w-[18px] text-center leading-none">
                {notifications.length}
              </span>
            </h2>
            <button
              onClick={markAllRead}
              disabled={markingRead}
              className="flex items-center gap-1.5 text-xs text-indigo-500 hover:text-indigo-400 transition-colors disabled:opacity-50"
            >
              <CheckCheck size={13} />
              Marcar todas como leídas
            </button>
          </div>
          <div className="divide-y divide-border">
            {notifications.slice(0, 8).map(n => {
              const type = (n.type as string) || 'ai_action';
              const cfg = NOTIF_CONFIG[type] ?? NOTIF_CONFIG.ai_action;
              return (
                <div key={n.id as string} className="flex items-start gap-3 px-4 py-3 hover:bg-muted/20 transition-colors group">
                  <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5', cfg.bg)}>
                    <span className={cfg.color}>{cfg.icon}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    {n.link ? (
                      <a href={n.link as string} className="text-sm font-medium text-foreground hover:text-indigo-400 transition-colors truncate block">
                        {n.title as string}
                      </a>
                    ) : (
                      <p className="text-sm font-medium text-foreground truncate">{n.title as string}</p>
                    )}
                    {(n.body as string | null) && (
                      <p className="text-xs text-muted-foreground truncate mt-0.5">{n.body as string}</p>
                    )}
                    <p className="text-xs text-muted-foreground/60 mt-0.5">
                      {formatRelative(n.created_at as string)}
                    </p>
                  </div>
                  <button
                    onClick={() => dismissOne(n.id as string)}
                    className="p-1 text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover:opacity-100 flex-shrink-0"
                    title="Descartar"
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })}
          </div>
          {notifications.length > 8 && (
            <div className="p-3 border-t border-border text-center">
              <span className="text-xs text-muted-foreground">+{notifications.length - 8} más</span>
            </div>
          )}
        </div>
      )}

      {/* Active Sprints */}
      {activeSprints.length > 0 && (
        <div className="bg-card border border-border rounded-xl">
          <div className="p-4 border-b border-border">
            <h2 className="font-semibold text-sm flex items-center gap-2">
              <Zap size={16} className="text-green-400" />
              Sprints activos
            </h2>
          </div>
          <div className="divide-y divide-border">
            {activeSprints.map(sprint => {
              const progress = sprint.velocity_planned ? (sprint.velocity_completed as number) / (sprint.velocity_planned as number) : 0;
              return (
                <Link key={sprint.id as string} href={`/sprints/${sprint.id}`}>
                  <div className="px-4 py-3 hover:bg-muted/30 transition-colors">
                    <div className="flex items-center justify-between mb-2">
                      <div>
                        <span className="text-sm font-medium">{sprint.name as string}</span>
                        <span className="text-xs text-muted-foreground ml-2">
                          {((sprint.projects as { name: string })?.name)}
                        </span>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {sprint.velocity_completed as number}/{sprint.velocity_planned as number} pts
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all"
                        style={{ width: `${Math.min(progress * 100, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between mt-1">
                      <span className="text-xs text-muted-foreground">
                        Fin: {sprint.end_date ? new Date(sprint.end_date as string).toLocaleDateString('es', { day: 'numeric', month: 'short' }) : 'Sin fecha'}
                      </span>
                      <span className="text-xs text-muted-foreground">{Math.round(progress * 100)}%</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
