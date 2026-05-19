'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Sparkles, Zap, Video, CheckCircle2, Clock, AlertTriangle,
  TrendingUp, ArrowRight, Bot, BarChart3, Plus, RefreshCw, Target
} from 'lucide-react';
import { formatRelative, getPriorityBg, getStatusColor, cn } from '@/lib/utils';
import { toast } from 'sonner';

interface DashboardProps {
  user: Record<string, unknown> | null;
  workspace: Record<string, unknown> | null;
  activeSprints: Record<string, unknown>[];
  myTasks: Record<string, unknown>[];
  upcomingMeetings: Record<string, unknown>[];
  notifications: Record<string, unknown>[];
}

const AI_QUICK_ACTIONS = [
  { label: 'Crear sprint 2 semanas', command: 'Crea un sprint de 2 semanas para el proyecto activo', icon: Zap, color: 'text-indigo-400' },
  { label: 'Detectar blockers', command: 'Detecta los blockers del sprint actual', icon: AlertTriangle, color: 'text-orange-400' },
  { label: 'Resumen del día', command: 'Dame el resumen del daily standup de hoy', icon: BarChart3, color: 'text-green-400' },
  { label: 'Organizar daily', command: 'Organiza un daily standup para mañana a las 9:00', icon: Video, color: 'text-blue-400' },
];

export function DashboardClient({ user, workspace, activeSprints, myTasks, upcomingMeetings, notifications }: DashboardProps) {
  const [aiInput, setAiInput] = useState('');
  const [aiResponse, setAiResponse] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  const userName = (user?.full_name as string)?.split(' ')[0] || 'Usuario';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';

  const sendAICommand = async (command: string) => {
    setAiLoading(true);
    setAiResponse('');
    const cmd = command || aiInput;
    if (!cmd.trim()) { setAiLoading(false); return; }

    try {
      const res = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd, workspaceId: workspace?.id }),
      });

      if (!res.ok) throw new Error('AI error');
      const data = await res.json();
      setAiResponse(data.response || 'Sin respuesta');
      setAiInput('');
    } catch {
      toast.error('Error al procesar comando IA');
    } finally {
      setAiLoading(false);
    }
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
          { label: 'Notificaciones', value: notifications.length, sub: 'sin leer', icon: AlertTriangle, color: 'text-orange-500', bg: 'bg-orange-50 dark:bg-orange-950/30' },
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
        {/* AI Command Center */}
        <div className="lg:col-span-2 bg-card border border-border rounded-xl overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border-b border-border p-4">
            <div className="flex items-center gap-2 mb-1">
              <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
              <h2 className="font-semibold text-sm flex items-center gap-2">
                <Sparkles size={16} className="text-indigo-400" />
                Centro de Comandos IA
              </h2>
            </div>
            <p className="text-xs text-muted-foreground">Dile a la IA qué hacer con tu equipo y proyectos</p>
          </div>

          {/* Quick Actions */}
          <div className="p-4 grid grid-cols-2 gap-2">
            {AI_QUICK_ACTIONS.map(({ label, command, icon: Icon, color }) => (
              <button
                key={label}
                onClick={() => sendAICommand(command)}
                disabled={aiLoading}
                className="flex items-center gap-2 p-2.5 rounded-lg border border-border hover:bg-muted/50 transition-colors text-left text-xs group disabled:opacity-50"
              >
                <Icon size={14} className={cn(color, 'flex-shrink-0')} />
                <span className="text-muted-foreground group-hover:text-foreground transition-colors">{label}</span>
              </button>
            ))}
          </div>

          {/* Custom Input */}
          <div className="px-4 pb-4">
            <div className="flex gap-2">
              <input
                value={aiInput}
                onChange={e => setAiInput(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendAICommand(aiInput)}
                placeholder="@IA crea sprint / asigna tarea / resume reunión..."
                className="flex-1 px-3 py-2.5 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50"
              />
              <button
                onClick={() => sendAICommand(aiInput)}
                disabled={aiLoading || !aiInput.trim()}
                className="px-4 py-2.5 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 disabled:opacity-50 transition-colors flex items-center gap-2"
              >
                {aiLoading ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {aiLoading ? '' : 'Enviar'}
              </button>
            </div>

            {aiResponse && (
              <div className="mt-3 p-3 bg-muted/50 rounded-lg border border-border text-sm text-foreground whitespace-pre-wrap animate-fade-in">
                <div className="flex items-center gap-2 mb-2">
                  <Bot size={14} className="text-indigo-400" />
                  <span className="text-xs font-medium text-indigo-400">Respuesta IA</span>
                </div>
                {aiResponse}
              </div>
            )}
          </div>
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
