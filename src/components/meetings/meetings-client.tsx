'use client';

import { useState } from 'react';
import {
  Video, Plus, Calendar, Clock, Users, Sparkles, CheckCircle2,
  AlertCircle, FileText, ExternalLink, Play, RefreshCw, ChevronDown,
  Bot, Upload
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
}

const MEETING_TYPES = [
  { value: 'daily', label: 'Daily Standup', duration: 15 },
  { value: 'planning', label: 'Sprint Planning', duration: 90 },
  { value: 'review', label: 'Sprint Review', duration: 60 },
  { value: 'retrospective', label: 'Retrospectiva', duration: 60 },
  { value: 'general', label: 'General', duration: 60 },
  { value: 'one_on_one', label: '1:1', duration: 30 },
];

export function MeetingsClient({ meetings: initialMeetings, projects, workspaceId, userId }: MeetingsClientProps) {
  const [meetings, setMeetings] = useState(initialMeetings);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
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

  const today = new Date();
  const filteredMeetings = meetings.filter(m => {
    const d = new Date(m.scheduled_start);
    if (filter === 'upcoming') return d >= today;
    if (filter === 'past') return d < today;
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
              {selectedMeeting.google_meet_url && (
                <a href={selectedMeeting.google_meet_url} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg text-sm font-medium hover:bg-green-600 transition-colors">
                  <Video size={14} />
                  Unirse al Meet
                  <ExternalLink size={12} />
                </a>
              )}
              <button
                onClick={() => setShowTranscriptInput(!showTranscriptInput)}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-500 rounded-lg text-sm hover:bg-indigo-500/20 transition-colors"
              >
                <Upload size={14} />
                Subir transcripción
              </button>
            </div>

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
