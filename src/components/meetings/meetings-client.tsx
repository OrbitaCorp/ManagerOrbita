'use client';

import { useState, useEffect } from 'react';
import { createClientSupabase } from '@/lib/supabase/client';
import {
  Video, Plus, Calendar, Clock, Users, Sparkles, CheckCircle2,
  AlertCircle, ExternalLink, RefreshCw,
  Bot, Upload, XCircle, CalendarClock, Pencil
} from 'lucide-react';
import { cn, formatRelative } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Meeting {
  id: string;
  title: string;
  type: string;
  status: string;
  scheduled_start: string;
  scheduled_end: string;
  google_meet_url?: string;
  ai_summary?: string;
  ai_action_items?: unknown[];
  ai_blockers?: unknown[];
  ai_productivity_score?: number;
  ai_sentiment?: number;
  processing_status?: string;
  organizer_id: string;
}

interface Project {
  id: string;
  name: string;
  icon: string;
  color: string;
}

interface MeetingsClientProps {
  meetings: Meeting[];
  projects: Project[];
  workspaceId: string;
  userId: string;
  initialSelectedMeetingId?: string;
}

const MEETING_TYPES = [
  { value: 'daily', label: 'Daily Standup', duration: 15 },
  { value: 'planning', label: 'Sprint Planning', duration: 90 },
  { value: 'review', label: 'Sprint Review', duration: 60 },
  { value: 'retrospective', label: 'Retrospectiva', duration: 60 },
  { value: 'general', label: 'General', duration: 60 },
  { value: 'one_on_one', label: '1:1', duration: 30 },
];

export function MeetingsClient({ meetings: initialMeetings, projects, workspaceId, userId, initialSelectedMeetingId }: MeetingsClientProps) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(
    initialSelectedMeetingId ? (initialMeetings.find(m => m.id === initialSelectedMeetingId) ?? null) : null
  );
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [transcript, setTranscript] = useState('');
  const [showTranscriptInput, setShowTranscriptInput] = useState(false);
  const [filter, setFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming');

  const [createForm, setCreateForm] = useState({
    title: '', type: 'general', projectId: '',
    date: new Date().toISOString().split('T')[0],
    time: '09:00', duration: 60,
  });

  const [showRescheduleForm, setShowRescheduleForm] = useState(false);
  const [rescheduleForm, setRescheduleForm] = useState({ date: '', time: '', duration: 60, newTitle: '' });
  const [actionLoading, setActionLoading] = useState<string | null>(null); // 'cancel' | 'reschedule'
  const [confirmCancel, setConfirmCancel] = useState(false);

  // Real-time sync: pick up meetings created via AI chat or other clients
  useEffect(() => {
    const supabase = createClientSupabase();
    const channel = supabase
      .channel('meetings-rt')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'meetings', filter: `workspace_id=eq.${workspaceId}` },
        (payload) => {
          setMeetings(prev => {
            if (prev.some(m => m.id === (payload.new as Meeting).id)) return prev;
            return [payload.new as Meeting, ...prev];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'meetings', filter: `workspace_id=eq.${workspaceId}` },
        (payload) => {
          setMeetings(prev => prev.map(m => m.id === (payload.new as Meeting).id ? { ...m, ...payload.new as Meeting } : m));
          setSelectedMeeting(prev => prev?.id === (payload.new as Meeting).id ? { ...prev, ...payload.new as Meeting } : prev);
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [workspaceId]);

  const today = new Date();
  const filteredMeetings = meetings.filter(m => {
    const d = new Date(m.scheduled_start);
    if (filter === 'upcoming') return d >= today && m.status !== 'cancelled';
    if (filter === 'past') return d < today || m.status === 'cancelled';
    return true;
  });

  const handleCreateMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    const startTime = new Date(`${createForm.date}T${createForm.time}`);
    const endTime = new Date(startTime.getTime() + createForm.duration * 60000);

    try {
      const res = await fetch('/api/mcp/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'createMeeting',
          workspaceId,
          projectId: createForm.projectId || undefined,
          title: createForm.title,
          type: createForm.type,
          scheduledStart: startTime.toISOString(),
          scheduledEnd: endTime.toISOString(),
          createGoogleMeet: true,
        }),
      });
      if (!res.ok) throw new Error();
      const newMeeting = await res.json();
      setMeetings(prev => [newMeeting, ...prev]);
      setShowCreateForm(false);
      toast.success('Reunión creada con Google Meet');
    } catch {
      toast.error('Error al crear la reunión');
    }
  };

  const handleProcessTranscript = async (meetingId: string) => {
    if (!transcript.trim()) { toast.error('Agrega la transcripción primero'); return; }
    setProcessingId(meetingId);

    try {
      const res = await fetch('/api/mcp/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'processTranscript',
          meetingId,
          workspaceId,
          transcript,
          autoCreateTasks: true,
          projectId: selectedMeeting?.type === 'planning' ? projects[0]?.id : undefined,
        }),
      });
      if (!res.ok) throw new Error();
      const result = await res.json();

      // Update meeting in state
      setMeetings(prev => prev.map(m => m.id === meetingId ? {
        ...m,
        ai_summary: result.summary,
        ai_action_items: result.actionItems,
        ai_blockers: result.blockers,
        processing_status: 'completed',
        status: 'completed',
      } : m));

      if (selectedMeeting?.id === meetingId) {
        setSelectedMeeting(prev => prev ? { ...prev, ai_summary: result.summary, processing_status: 'completed' } : null);
      }

      setTranscript('');
      setShowTranscriptInput(false);
      toast.success(`✅ Reunión procesada · ${result.createdTasksCount} tareas creadas`, {
        description: result.actionItems?.length ? `${result.actionItems.length} action items detectados` : undefined,
      });
    } catch {
      toast.error('Error al procesar la transcripción');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCancelMeeting = async (meetingId: string) => {
    if (!confirmCancel) { setConfirmCancel(true); return; }
    setActionLoading('cancel');
    try {
      const res = await fetch(`/api/mcp/meeting`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancelMeeting', meetingId, workspaceId }),
      });
      if (!res.ok) throw new Error();
      setMeetings(prev => prev.map(m => m.id === meetingId ? { ...m, status: 'cancelled' } : m));
      setSelectedMeeting(prev => prev?.id === meetingId ? { ...prev, status: 'cancelled' } : prev);
      setConfirmCancel(false);
      toast.success('Reunión cancelada · asistentes notificados');
    } catch {
      toast.error('Error al cancelar la reunión');
    } finally {
      setActionLoading(null);
    }
  };

  const handleRescheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMeeting || !rescheduleForm.date || !rescheduleForm.time) return;
    setActionLoading('reschedule');
    const newStart = new Date(`${rescheduleForm.date}T${rescheduleForm.time}`);
    const newEnd = new Date(newStart.getTime() + rescheduleForm.duration * 60000);
    try {
      const res = await fetch('/api/mcp/meeting', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'rescheduleMeeting',
          meetingId: selectedMeeting.id,
          workspaceId,
          newStart: newStart.toISOString(),
          newEnd: newEnd.toISOString(),
          newTitle: rescheduleForm.newTitle || undefined,
        }),
      });
      if (!res.ok) throw new Error();
      const updated = await res.json();
      setMeetings(prev => prev.map(m => m.id === updated.id ? { ...m, ...updated } : m));
      setSelectedMeeting(prev => prev?.id === updated.id ? { ...prev, ...updated } : prev);
      setShowRescheduleForm(false);
      toast.success('Reunión reprogramada · asistentes notificados');
    } catch {
      toast.error('Error al reprogramar');
    } finally {
      setActionLoading(null);
    }
  };

  const meetingTypeColors: Record<string, string> = {
    daily: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    planning: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300',
    review: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
    retrospective: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300',
    general: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    one_on_one: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  };

  return (
    <div className="flex h-[calc(100vh-0px)] overflow-hidden">
      {/* Meeting List */}
      <div className="w-80 border-r border-border flex flex-col flex-shrink-0">
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between mb-3">
            <h1 className="font-semibold">Meetings</h1>
            <button
              onClick={() => setShowCreateForm(true)}
              className="p-1.5 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 transition-colors"
            >
              <Plus size={14} />
            </button>
          </div>
          <div className="flex gap-1">
            {(['upcoming', 'past', 'all'] as const).map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={cn('flex-1 py-1 text-xs rounded-md transition-colors', filter === f ? 'bg-indigo-500 text-white' : 'text-muted-foreground hover:bg-muted/50')}
              >
                {f === 'upcoming' ? 'Próximas' : f === 'past' ? 'Pasadas' : 'Todas'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {filteredMeetings.length === 0 ? (
            <div className="text-center py-12 px-4">
              <Video size={32} className="text-muted-foreground mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-3">Sin reuniones {filter === 'upcoming' ? 'próximas' : 'pasadas'}</p>
              <button onClick={() => setShowCreateForm(true)} className="text-xs text-indigo-500 hover:underline">
                + Programar reunión
              </button>
            </div>
          ) : filteredMeetings.map(meeting => (
            <button
              key={meeting.id}
              onClick={() => setSelectedMeeting(meeting)}
              className={cn('w-full text-left p-3 border-b border-border hover:bg-muted/30 transition-colors', selectedMeeting?.id === meeting.id && 'bg-indigo-500/10 border-l-2 border-l-indigo-500')}
            >
              <div className="flex items-start justify-between gap-2 mb-1">
                <p className="text-sm font-medium text-foreground line-clamp-1">{meeting.title}</p>
                <span className={cn('text-xs px-1.5 py-0.5 rounded-full flex-shrink-0', meetingTypeColors[meeting.type] || meetingTypeColors.general)}>
                  {meeting.type}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Clock size={11} />
                <span>{new Date(meeting.scheduled_start).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                <span>{new Date(meeting.scheduled_start).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}</span>
              </div>
              {meeting.google_meet_url && (
                <div className="flex items-center gap-1 mt-1 text-xs text-green-500">
                  <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                  Google Meet
                </div>
              )}
              {meeting.processing_status === 'completed' && (
                <div className="flex items-center gap-1 mt-1 text-xs text-indigo-500">
                  <Bot size={10} />
                  Procesada por IA
                </div>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Meeting Detail */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {showCreateForm && (
          <div className="p-6">
            <h2 className="text-lg font-bold mb-4">Nueva reunión</h2>
            <form onSubmit={handleCreateMeeting} className="space-y-4 max-w-lg">
              <div>
                <label className="text-sm font-medium block mb-1.5">Título</label>
                <input
                  type="text" required value={createForm.title}
                  onChange={e => setCreateForm(p => ({ ...p, title: e.target.value }))}
                  placeholder="Sprint Planning - Sprint 5"
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium block mb-1.5">Tipo</label>
                  <select value={createForm.type} onChange={e => setCreateForm(p => ({ ...p, type: e.target.value, duration: MEETING_TYPES.find(t => t.value === e.target.value)?.duration || 60 }))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none">
                    {MEETING_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium block mb-1.5">Proyecto</label>
                  <select value={createForm.projectId} onChange={e => setCreateForm(p => ({ ...p, projectId: e.target.value }))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none">
                    <option value="">Sin proyecto</option>
                    {projects.map(p => <option key={p.id} value={p.id}>{p.icon} {p.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-sm font-medium block mb-1.5">Fecha</label>
                  <input type="date" value={createForm.date} onChange={e => setCreateForm(p => ({ ...p, date: e.target.value }))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="text-sm font-medium block mb-1.5">Hora</label>
                  <input type="time" value={createForm.time} onChange={e => setCreateForm(p => ({ ...p, time: e.target.value }))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm" />
                </div>
                <div>
                  <label className="text-sm font-medium block mb-1.5">Duración (min)</label>
                  <input type="number" value={createForm.duration} onChange={e => setCreateForm(p => ({ ...p, duration: parseInt(e.target.value) }))}
                    className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex gap-3">
                <button type="submit" className="flex-1 py-2.5 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 flex items-center justify-center gap-2">
                  <Video size={16} />
                  Crear con Google Meet
                </button>
                <button type="button" onClick={() => setShowCreateForm(false)} className="px-4 border border-border rounded-lg text-sm hover:bg-muted/50">
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        )}

        {selectedMeeting && !showCreateForm && (
          <div className="p-6 space-y-6">
            {/* Meeting Header */}
            <div>
              <div className="flex items-start justify-between mb-2">
                <h2 className="text-xl font-bold">{selectedMeeting.title}</h2>
                <span className={cn('text-xs px-2 py-1 rounded-full', meetingTypeColors[selectedMeeting.type])}>
                  {selectedMeeting.type}
                </span>
              </div>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Calendar size={14} />
                  {new Date(selectedMeeting.scheduled_start).toLocaleDateString('es', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </span>
                <span className="flex items-center gap-1.5">
                  <Clock size={14} />
                  {new Date(selectedMeeting.scheduled_start).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })} -
                  {new Date(selectedMeeting.scheduled_end).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 flex-wrap">
              {selectedMeeting.google_meet_url && selectedMeeting.status !== 'cancelled' && (
                <a href={selectedMeeting.google_meet_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg text-sm font-medium hover:bg-green-600 transition-colors">
                  <Video size={14} />
                  Unirse al Meet
                  <ExternalLink size={12} />
                </a>
              )}
              {selectedMeeting.status !== 'cancelled' && (
                <>
                  <button
                    onClick={() => { setShowRescheduleForm(!showRescheduleForm); setConfirmCancel(false); setRescheduleForm({ date: selectedMeeting.scheduled_start.split('T')[0], time: new Date(selectedMeeting.scheduled_start).toTimeString().slice(0,5), duration: Math.round((new Date(selectedMeeting.scheduled_end).getTime() - new Date(selectedMeeting.scheduled_start).getTime()) / 60000), newTitle: '' }); }}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 rounded-lg text-sm hover:bg-indigo-500/20 transition-colors"
                  >
                    <CalendarClock size={14} />
                    Reprogramar
                  </button>
                  <button
                    onClick={() => handleCancelMeeting(selectedMeeting.id)}
                    disabled={actionLoading === 'cancel'}
                    className={cn(
                      'flex items-center gap-2 px-4 py-2 rounded-lg text-sm transition-colors',
                      confirmCancel
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20'
                    )}
                  >
                    {actionLoading === 'cancel' ? <RefreshCw size={14} className="animate-spin" /> : <XCircle size={14} />}
                    {confirmCancel ? '¿Confirmar cancelación?' : 'Cancelar reunión'}
                  </button>
                  {confirmCancel && (
                    <button onClick={() => setConfirmCancel(false)} className="px-3 py-2 text-xs text-muted-foreground hover:text-foreground border border-border rounded-lg">
                      No cancelar
                    </button>
                  )}
                </>
              )}
              {selectedMeeting.status !== 'cancelled' && (
                <button
                  onClick={() => setShowTranscriptInput(!showTranscriptInput)}
                  className="flex items-center gap-2 px-4 py-2 bg-muted/50 border border-border text-muted-foreground rounded-lg text-sm hover:bg-muted transition-colors"
                >
                  <Upload size={14} />
                  Subir transcripción
                </button>
              )}
              {selectedMeeting.status === 'cancelled' && (
                <span className="flex items-center gap-2 px-4 py-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-lg text-sm">
                  <XCircle size={14} />
                  Reunión cancelada
                </span>
              )}
            </div>

            {/* Reschedule form */}
            {showRescheduleForm && selectedMeeting.status !== 'cancelled' && (
              <form onSubmit={handleRescheduleMeeting} className="p-4 bg-indigo-500/5 border border-indigo-500/20 rounded-xl space-y-3">
                <h3 className="font-medium text-sm flex items-center gap-2">
                  <CalendarClock size={15} className="text-indigo-400" />
                  Reprogramar reunión
                </h3>
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Nuevo título (opcional)</label>
                  <div className="relative">
                    <Pencil size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                    <input
                      type="text"
                      value={rescheduleForm.newTitle}
                      onChange={e => setRescheduleForm(p => ({ ...p, newTitle: e.target.value }))}
                      placeholder={selectedMeeting.title}
                      className="w-full pl-8 pr-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Fecha</label>
                    <input type="date" required value={rescheduleForm.date}
                      onChange={e => setRescheduleForm(p => ({ ...p, date: e.target.value }))}
                      className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Hora</label>
                    <input type="time" required value={rescheduleForm.time}
                      onChange={e => setRescheduleForm(p => ({ ...p, time: e.target.value }))}
                      className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Duración (min)</label>
                    <input type="number" min={15} max={480} value={rescheduleForm.duration}
                      onChange={e => setRescheduleForm(p => ({ ...p, duration: parseInt(e.target.value) || 60 }))}
                      className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button type="submit" disabled={actionLoading === 'reschedule'}
                    className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 disabled:opacity-60 transition-colors">
                    {actionLoading === 'reschedule' ? <RefreshCw size={14} className="animate-spin" /> : <CalendarClock size={14} />}
                    Confirmar reprogramación
                  </button>
                  <button type="button" onClick={() => setShowRescheduleForm(false)}
                    className="px-4 py-2 border border-border rounded-lg text-sm hover:bg-muted/50">
                    Cancelar
                  </button>
                </div>
              </form>
            )}

            {/* Transcript Input */}
            {showTranscriptInput && (
              <div className="space-y-3 animate-fade-in">
                <h3 className="font-medium text-sm">Pegar transcripción de la reunión</h3>
                <p className="text-xs text-muted-foreground">La IA procesará el texto y generará: resumen, tareas, decisiones, blockers y métricas de productividad.</p>
                <textarea
                  value={transcript}
                  onChange={e => setTranscript(e.target.value)}
                  placeholder="Pega aquí la transcripción de Google Meet, Zoom, o cualquier formato de texto..."
                  rows={8}
                  className="w-full px-3 py-2.5 bg-muted/50 border border-border rounded-lg text-sm resize-y focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
                <button
                  onClick={() => handleProcessTranscript(selectedMeeting.id)}
                  disabled={!!processingId || !transcript.trim()}
                  className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-50 transition-opacity"
                >
                  {processingId ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  {processingId ? 'Procesando con IA...' : 'Procesar con IA (Resumen + Tareas)'}
                </button>
              </div>
            )}

            {/* AI Summary */}
            {selectedMeeting.ai_summary && (
              <div className="bg-gradient-to-br from-indigo-500/5 to-purple-500/5 border border-indigo-500/20 rounded-xl p-4">
                <h3 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <Bot size={16} className="text-indigo-400" />
                  Resumen IA
                </h3>
                <div className="prose prose-sm dark:prose-invert max-w-none">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{selectedMeeting.ai_summary}</ReactMarkdown>
                </div>
              </div>
            )}

            {/* AI Metrics */}
            {(selectedMeeting.ai_productivity_score || selectedMeeting.ai_sentiment) && (
              <div className="grid grid-cols-2 gap-4">
                {selectedMeeting.ai_productivity_score && (
                  <div className="metric-card">
                    <p className="text-xs text-muted-foreground mb-1">Productividad</p>
                    <div className="text-2xl font-bold text-foreground">{Math.round(selectedMeeting.ai_productivity_score * 100)}%</div>
                    <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-green-500 rounded-full" style={{ width: `${selectedMeeting.ai_productivity_score * 100}%` }} />
                    </div>
                  </div>
                )}
                {selectedMeeting.ai_sentiment !== undefined && selectedMeeting.ai_sentiment !== null && (
                  <div className="metric-card">
                    <p className="text-xs text-muted-foreground mb-1">Sentiment</p>
                    <div className={cn('text-2xl font-bold', selectedMeeting.ai_sentiment > 0.3 ? 'text-green-500' : selectedMeeting.ai_sentiment > -0.3 ? 'text-yellow-500' : 'text-red-500')}>
                      {selectedMeeting.ai_sentiment > 0.3 ? '😊 Positivo' : selectedMeeting.ai_sentiment > -0.3 ? '😐 Neutro' : '😟 Negativo'}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Action Items */}
            {Array.isArray(selectedMeeting.ai_action_items) && selectedMeeting.ai_action_items.length > 0 && (
              <div>
                <h3 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <CheckCircle2 size={16} className="text-green-400" />
                  Action Items ({selectedMeeting.ai_action_items.length})
                </h3>
                <div className="space-y-2">
                  {(selectedMeeting.ai_action_items as Record<string, unknown>[]).map((item, i) => (
                    <div key={i} className="flex items-start gap-3 p-3 bg-muted/30 rounded-lg">
                      <div className="w-5 h-5 rounded-full border-2 border-border flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-medium">{item.title as string}</p>
                        {(item.assignee_name as string | null) && <p className="text-xs text-muted-foreground">{item.assignee_name as string} · {item.due_date as string}</p>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Blockers */}
            {Array.isArray(selectedMeeting.ai_blockers) && selectedMeeting.ai_blockers.length > 0 && (
              <div>
                <h3 className="font-semibold text-sm flex items-center gap-2 mb-3">
                  <AlertCircle size={16} className="text-red-400" />
                  Blockers detectados
                </h3>
                <div className="space-y-2">
                  {(selectedMeeting.ai_blockers as Record<string, unknown>[]).map((blocker, i) => (
                    <div key={i} className="p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-lg">
                      <p className="text-sm text-red-700 dark:text-red-300">{blocker.description as string}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!selectedMeeting && !showCreateForm && (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Video size={48} className="text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">Selecciona una reunión</h3>
              <p className="text-muted-foreground text-sm">o crea una nueva con Google Meet integrado</p>
              <button onClick={() => setShowCreateForm(true)} className="mt-4 flex items-center gap-2 mx-auto px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600">
                <Plus size={16} />
                Nueva reunión
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
