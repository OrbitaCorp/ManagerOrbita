'use client';

import { useState, useRef, useEffect } from 'react';
import { useChat } from 'ai/react';
import type { Message, ToolInvocation } from 'ai';
import { createClientSupabase } from '@/lib/supabase/client';
import {
  Bot, Send, Sparkles, User, RefreshCw, Zap, Video,
  AlertTriangle, BarChart3, Target, CheckCircle2, Copy,
  Mail, TrendingUp, Plus, Shield, Users, FileText,
  Activity, ArrowRight, ExternalLink,
  Paperclip, X, Image, File, Database, Loader2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// ──────────────────────────────────────────────────────────
// TOOL CONFIG — icon + label for each tool
// ──────────────────────────────────────────────────────────
const TOOL_CONFIG: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  createSprint:        { icon: <Zap size={12} />,        label: 'Crear Sprint',        color: 'text-indigo-400' },
  createTask:          { icon: <Plus size={12} />,        label: 'Crear Tarea',         color: 'text-blue-400' },
  assignTask:          { icon: <User size={12} />,        label: 'Asignar Tarea',       color: 'text-purple-400' },
  moveTask:            { icon: <Target size={12} />,      label: 'Mover Tarea',         color: 'text-cyan-400' },
  detectBlockers:      { icon: <AlertTriangle size={12} />, label: 'Detectar Blockers', color: 'text-orange-400' },
  generateDailySummary:{ icon: <BarChart3 size={12} />,   label: 'Daily Summary',       color: 'text-green-400' },
  generateRetrospective:{ icon: <FileText size={12} />,  label: 'Retrospectiva',       color: 'text-pink-400' },
  saveToKnowledge:      { icon: <Database size={12} />,  label: 'Guardar en Repositorio', color: 'text-emerald-400' },
  calculateVelocity:   { icon: <TrendingUp size={12} />,  label: 'Velocidad',           color: 'text-emerald-400' },
  createMeeting:       { icon: <Video size={12} />,       label: 'Crear Reunión',       color: 'text-blue-400' },
  detectRisk:          { icon: <Shield size={12} />,      label: 'Analizar Riesgo',     color: 'text-red-400' },
  detectBurnout:       { icon: <Users size={12} />,       label: 'Detectar Burnout',    color: 'text-orange-400' },
  getWorkload:         { icon: <Activity size={12} />,    label: 'Carga de Trabajo',    color: 'text-purple-400' },
  sendEmail:           { icon: <Mail size={12} />,        label: 'Enviar Email',        color: 'text-sky-400' },
};

const QUICK_COMMANDS = [
  { label: '🚀 Crear sprint 2 semanas', command: 'Crea un sprint de 2 semanas con IA' },
  { label: '🔍 Detectar blockers', command: 'Detecta los blockers del sprint actual' },
  { label: '📊 Daily summary', command: 'Genera el resumen del daily standup de hoy' },
  { label: '📈 Velocidad del equipo', command: 'Calcula la velocidad del equipo' },
  { label: '🎯 Analizar riesgo sprint', command: 'Analiza el riesgo del sprint actual' },
  { label: '😰 Burnout check', command: 'Detecta riesgo de burnout en el equipo' },
  { label: '📝 Generar retrospectiva', command: 'Genera la retrospectiva Scrum del sprint' },
  { label: '📅 Organizar daily', command: 'Crea una reunión daily para mañana a las 9:00 de 15 minutos' },
  { label: '📧 Reporte semanal', command: 'Envía el reporte semanal del proyecto por email' },
  { label: '⚖️ Carga del equipo', command: 'Muestra la carga de trabajo de cada miembro' },
];

// ──────────────────────────────────────────────────────────
// TOOL CALL CARD
// ──────────────────────────────────────────────────────────
function ToolCallCard({ invocation }: { invocation: ToolInvocation }) {
  const isRunning = invocation.state !== 'result';
  const result = invocation.state === 'result'
    ? (invocation.result as Record<string, unknown>)
    : null;
  const hasError = !!(result?.error);

  const config = TOOL_CONFIG[invocation.toolName] ?? {
    icon: <Sparkles size={12} />, label: invocation.toolName, color: 'text-muted-foreground',
  };

  // Build result summary text
  let summary = '';
  if (result && !hasError) {
    const r = result as Record<string, unknown>;
    if (r.message)       summary = r.message as string;
    else if (r.sprint)   summary = `Sprint "${(r.sprint as Record<string, string>).name}" creado`;
    else if (r.task)     summary = `"${(r.task as Record<string, string>).title}"`;
    else if (r.meeting) {
      const m = r.meeting as Record<string, string>;
      summary = m.googleMeetUrl ? `Google Meet listo` : `"${m.title}"`;
    }
    else if (r.velocity !== undefined) summary = `${r.velocity} pts/sprint`;
    else if (r.riskLevel)  summary = `Riesgo ${String(r.riskLevel).toUpperCase()} · ${Math.round((r.riskScore as number) * 100)}%`;
    else if (r.teamBurnoutRisk) summary = `Burnout del equipo: ${r.teamBurnoutRisk}`;
    else if (r.blockers)   summary = `${(r.blockers as unknown[]).length} blocker(s) detectados`;
    else if (r.trend)      summary = `Tendencia: ${r.trend}`;
    else if (r.success)    summary = 'Listo';
  }

  // Meet URL para mostrar link directo
  const meetUrl = result?.meeting
    ? (result.meeting as Record<string, string>).googleMeetUrl
    : undefined;

  return (
    <div className={cn(
      'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs my-0.5 max-w-full',
      hasError   ? 'border-red-500/30 bg-red-500/5 text-red-400' :
      isRunning  ? 'border-indigo-500/40 bg-indigo-500/8 text-indigo-400' :
                   'border-green-500/30 bg-green-500/5 text-green-400'
    )}>
      {isRunning ? (
        <RefreshCw size={11} className="animate-spin flex-shrink-0" />
      ) : hasError ? (
        <AlertTriangle size={11} className="flex-shrink-0 text-red-400" />
      ) : (
        <CheckCircle2 size={11} className="flex-shrink-0 text-green-400" />
      )}

      <span className={cn('font-medium flex-shrink-0', config.color)}>
        {config.icon}
      </span>
      <span className="font-medium flex-shrink-0">{config.label}</span>

      {isRunning && <span className="text-muted-foreground animate-pulse">ejecutando…</span>}
      {!isRunning && !hasError && summary && (
        <span className="text-muted-foreground truncate">— {summary}</span>
      )}
      {hasError && (
        <span className="truncate">{String(result?.error || 'Error')}</span>
      )}
      {meetUrl && (
        <a href={meetUrl} target="_blank" rel="noopener noreferrer"
          className="ml-1 flex items-center gap-1 text-blue-400 hover:text-blue-300 flex-shrink-0">
          <ExternalLink size={10} />
          <span>Abrir Meet</span>
        </a>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────
// MESSAGE BUBBLE
// ──────────────────────────────────────────────────────────
function MessageBubble({ msg }: { msg: Message }) {
  const isAI = msg.role === 'assistant';

  const copyMessage = () => {
    navigator.clipboard.writeText(msg.content);
    toast.success('Copiado');
  };

  return (
    <div className={cn('flex gap-2.5 group animate-fade-in', isAI ? '' : 'flex-row-reverse')}>
      {/* Avatar */}
      <div className={cn(
        'w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5 text-white',
        isAI ? 'bg-gradient-to-br from-indigo-500 to-purple-600' : 'bg-gradient-to-br from-slate-600 to-slate-700'
      )}>
        {isAI ? <Bot size={13} /> : <User size={13} />}
      </div>

      {/* Content */}
      <div className={cn('max-w-[82%] space-y-1', isAI ? '' : 'items-end flex flex-col')}>
        {/* Tool calls (shown above text for AI messages) */}
        {isAI && msg.toolInvocations && msg.toolInvocations.length > 0 && (
          <div className="flex flex-col gap-0.5">
            {msg.toolInvocations.map(inv => (
              <ToolCallCard key={inv.toolCallId} invocation={inv} />
            ))}
          </div>
        )}

        {/* Text content */}
        {msg.content && (
          <div className={cn(
            'rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
            isAI
              ? 'bg-muted text-foreground rounded-tl-sm'
              : 'bg-indigo-500 text-white rounded-tr-sm'
          )}>
            {isAI ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-headings:my-2 prose-li:my-0.5 prose-code:text-indigo-400 prose-pre:bg-background"
              >
                {msg.content}
              </ReactMarkdown>
            ) : (
              <p className="whitespace-pre-wrap">{msg.content}</p>
            )}
          </div>
        )}

        {/* Footer */}
        {isAI && (
          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity pl-1">
            <button onClick={copyMessage} className="text-muted-foreground hover:text-foreground transition-colors">
              <Copy size={11} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────
// FILE ATTACHMENT HELPERS
// ──────────────────────────────────────────────────────────
interface AttachedFile {
  id: string;
  name: string;
  size: number;
  content: string;
  loading: boolean;
  error?: string;
}

const FILE_TYPE_CONFIG: Record<string, { icon: React.ReactNode; color: string; bg: string }> = {
  pdf:  { icon: <FileText size={12} />,  color: 'text-red-400',    bg: 'bg-red-500/10 border-red-500/30' },
  docx: { icon: <FileText size={12} />,  color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30' },
  doc:  { icon: <FileText size={12} />,  color: 'text-blue-400',   bg: 'bg-blue-500/10 border-blue-500/30' },
  txt:  { icon: <File size={12} />,      color: 'text-amber-400',  bg: 'bg-amber-500/10 border-amber-500/30' },
  md:   { icon: <File size={12} />,      color: 'text-amber-400',  bg: 'bg-amber-500/10 border-amber-500/30' },
  jpg:  { icon: <Image size={12} />,     color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  jpeg: { icon: <Image size={12} />,     color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  png:  { icon: <Image size={12} />,     color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  gif:  { icon: <Image size={12} />,     color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  webp: { icon: <Image size={12} />,     color: 'text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
};
const TEXT_EXTS = new Set(['txt','md','js','ts','tsx','jsx','css','json','html','xml','py','java','go','rs','c','cpp','cs','rb','php','sh','yaml','yml','env','sql']);
const SERVER_EXTS = new Set(['pdf','docx','doc']);
const IMAGE_EXTS = new Set(['jpg','jpeg','png','gif','webp','svg']);

function getFileTypeConfig(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() || '';
  return FILE_TYPE_CONFIG[ext] ?? { icon: <File size={12} />, color: 'text-muted-foreground', bg: 'bg-muted border-border' };
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

// ──────────────────────────────────────────────────────────
// MAIN CHAT INTERFACE
// ──────────────────────────────────────────────────────────
interface AIChatProps {
  workspaceId: string;
  channelId: string;
  userId: string;
  initialMessages?: Array<{ id: string; content: string; is_ai_response: boolean; created_at: string }>;
  projectId?: string;
}

export function AIChatInterface({ workspaceId, channelId, userId, initialMessages = [], projectId }: AIChatProps) {
  const supabase = createClientSupabase();

  // Convert DB messages to useChat format
  const seedMessages: Message[] = initialMessages.slice(-40).map(m => ({
    id: m.id,
    role: m.is_ai_response ? 'assistant' : 'user',
    content: m.content,
    createdAt: new Date(m.created_at),
  }));

  const saveMessage = async (content: string, isAI: boolean) => {
    if (!channelId || !content.trim()) return;
    try {
      await supabase.from('chat_messages').insert({
        channel_id: channelId,
        workspace_id: workspaceId,
        user_id: userId,
        content,
        is_ai_response: isAI,
      });
    } catch { /* non-critical */ }
  };

  const { messages, input, handleInputChange, handleSubmit, setInput, isLoading, append } = useChat({
    api: '/api/ai/chat',
    body: { workspaceId, channelId, projectId },
    initialMessages: seedMessages,
    onError: () => toast.error('Error al conectar con la IA'),
    onFinish: (message) => {
      saveMessage(message.content, true);
    },
  });

  const [showCommands, setShowCommands] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (file: File) => {
    const id = `${file.name}-${Date.now()}`;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    setAttachedFiles(prev => [...prev, { id, name: file.name, size: file.size, content: '', loading: true }]);

    try {
      let content = '';
      if (TEXT_EXTS.has(ext)) {
        content = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve((e.target?.result as string) || '');
          reader.readAsText(file);
        });
      } else if (SERVER_EXTS.has(ext)) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/ai/extract', { method: 'POST', body: formData });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        content = data.text || '';
      } else if (IMAGE_EXTS.has(ext)) {
        content = `[Imagen adjunta: ${file.name}]`;
      } else {
        content = `[Archivo adjunto: ${file.name} — tipo no compatible para extracción de texto]`;
      }
      setAttachedFiles(prev => prev.map(f => f.id === id ? { ...f, content, loading: false } : f));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error';
      setAttachedFiles(prev => prev.map(f => f.id === id ? { ...f, loading: false, error: msg } : f));
    }
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    Array.from(e.target.files || []).forEach(processFile);
    e.target.value = '';
  };

  const removeFile = (id: string) => setAttachedFiles(prev => prev.filter(f => f.id !== id));

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const sendQuickCommand = (command: string) => {
    setShowCommands(false);
    saveMessage(command, false);
    append({ role: 'user', content: command });
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text && attachedFiles.length === 0) return;
    if (attachedFiles.some(f => f.loading)) {
      toast('Esperá que terminen de procesarse los archivos');
      return;
    }

    if (attachedFiles.length > 0) {
      const fileParts = attachedFiles.map(f =>
        f.error ? `\n\n--- Archivo: ${f.name} (error: ${f.error}) ---` :
        `\n\n--- Archivo adjunto: ${f.name} ---\n${f.content}`
      ).join('');
      const fullContent = (text || 'Analizá los archivos adjuntos') + fileParts;
      saveMessage(fullContent, false);
      append({ role: 'user', content: fullContent });
      setInput('');
      setAttachedFiles([]);
    } else {
      saveMessage(text, false);
      setShowCommands(false);
      handleSubmit(e);
    }
  };

  // Determine latest model used
  const lastAIMsg = [...messages].reverse().find(m => m.role === 'assistant');
  const hasToolCalls = messages.some(m => m.toolInvocations?.length);

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* ── Header ── */}
      <div className="border-b border-border px-5 py-3 flex items-center gap-3 bg-card/80 backdrop-blur flex-shrink-0">
        <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
          <Bot size={16} className="text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold text-sm">Orbi — AI Agent</h1>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <p className="text-xs text-muted-foreground truncate">
              {hasToolCalls ? 'Herramientas activas · ' : ''}Groq · Gemini · DeepSeek · Ollama
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="ai-badge hidden sm:flex"><Sparkles size={10} />AI-Native</span>
        </div>
      </div>

      {/* ── Messages ── */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-4 py-4 space-y-3">
        {/* Empty state */}
        {messages.length === 0 && !isLoading && (
          <div className="flex flex-col items-center justify-center h-full text-center px-6">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mb-4">
              <Bot size={28} className="text-white" />
            </div>
            <h2 className="text-lg font-bold mb-1">Hola, soy Orbi 👋</h2>
            <p className="text-muted-foreground text-sm max-w-sm mb-6">
              Tu Scrum Master virtual. Puedo crear sprints, asignar tareas,
              detectar blockers, enviar reportes por Gmail y mucho más — de verdad.
            </p>
            <div className="grid grid-cols-2 gap-2 w-full max-w-md">
              {QUICK_COMMANDS.slice(0, 6).map(({ label, command }) => (
                <button key={label} onClick={() => sendQuickCommand(command)}
                  className="p-2.5 text-left rounded-xl border border-border hover:bg-muted/50 hover:border-indigo-500/50 transition-all text-xs text-muted-foreground hover:text-foreground">
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message list */}
        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}

        {/* Typing indicator */}
        {isLoading && (
          <div className="flex gap-2.5 animate-fade-in">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
              <Bot size={13} className="text-white" />
            </div>
            <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-3">
              <div className="flex items-center gap-1">
                {[0, 150, 300].map(delay => (
                  <div key={delay} className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
                    style={{ animationDelay: `${delay}ms` }} />
                ))}
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* ── Quick Commands Dropdown ── */}
      {showCommands && (
        <div className="mx-4 mb-2 bg-card border border-border rounded-xl shadow-xl overflow-hidden animate-fade-in z-10">
          <div className="px-3 py-2 border-b border-border flex items-center justify-between">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Acciones rápidas</p>
            <Sparkles size={12} className="text-indigo-400" />
          </div>
          <div className="p-1 max-h-52 overflow-y-auto scrollbar-thin">
            {QUICK_COMMANDS.map(({ label, command }) => (
              <button key={label} onClick={() => sendQuickCommand(command)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-muted/50 rounded-lg transition-colors flex items-center gap-2 group">
                <span className="flex-1">{label}</span>
                <ArrowRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Input ── */}
      <div className="border-t border-border p-3 bg-card/80 backdrop-blur flex-shrink-0">
        {/* File chips */}
        {attachedFiles.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2 max-w-4xl mx-auto">
            {attachedFiles.map(f => {
              const cfg = getFileTypeConfig(f.name);
              return (
                <div key={f.id} className={cn(
                  'flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs',
                  f.error ? 'bg-red-500/10 border-red-500/30 text-red-400' : cfg.bg
                )}>
                  <span className={f.error ? 'text-red-400' : cfg.color}>{cfg.icon}</span>
                  <span className="max-w-[120px] truncate font-medium">{f.name}</span>
                  <span className="text-muted-foreground">{formatBytes(f.size)}</span>
                  {f.loading ? (
                    <Loader2 size={10} className="animate-spin text-muted-foreground" />
                  ) : f.error ? (
                    <span title={f.error}><AlertTriangle size={10} className="text-red-400" /></span>
                  ) : (
                    <CheckCircle2 size={10} className="text-green-400" />
                  )}
                  <button onClick={() => removeFile(f.id)} className="ml-0.5 text-muted-foreground hover:text-foreground transition-colors">
                    <X size={10} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <form
          onSubmit={handleFormSubmit}
          className="flex items-center gap-2 max-w-4xl mx-auto"
        >
          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.pdf,.doc,.docx,.js,.ts,.tsx,.jsx,.json,.html,.css,.py,.java,.go,.rs,.c,.cpp,.cs,.rb,.php,.sh,.yaml,.yml,.sql,.jpg,.jpeg,.png,.gif,.webp"
            onChange={handleFilesSelected}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => setShowCommands(p => !p)}
            className={cn(
              'p-2.5 rounded-xl border transition-all flex-shrink-0',
              showCommands
                ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-400'
                : 'border-border text-muted-foreground hover:bg-muted/50'
            )}
            title="Comandos rápidos"
          >
            <Sparkles size={15} />
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'p-2.5 rounded-xl border transition-all flex-shrink-0',
              attachedFiles.length > 0
                ? 'bg-indigo-500/15 border-indigo-500/50 text-indigo-400'
                : 'border-border text-muted-foreground hover:bg-muted/50'
            )}
            title="Adjuntar archivo"
          >
            <Paperclip size={15} />
          </button>

          <input
            ref={inputRef}
            value={input}
            onChange={handleInputChange}
            placeholder={attachedFiles.length > 0 ? 'Instrucción para los archivos... o "guardá en el repositorio de [proyecto]"' : '@IA crea sprint / asigna tarea a Juan / detecta blockers...'}
            disabled={isLoading}
            className="flex-1 px-4 py-2.5 bg-muted/50 border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500/50 transition-all disabled:opacity-50"
          />

          <button
            type="submit"
            disabled={isLoading || (attachedFiles.length === 0 && !input.trim()) || attachedFiles.some(f => f.loading)}
            className="p-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-xl hover:opacity-90 disabled:opacity-40 transition-opacity flex-shrink-0"
          >
            {isLoading ? <RefreshCw size={15} className="animate-spin" /> : <Send size={15} />}
          </button>
        </form>

        <p className="text-center text-xs text-muted-foreground mt-2 opacity-60">
          Orbi ejecuta acciones reales · Gmail · Google Meet · Supabase · Adjuntá archivos con 📎
        </p>
      </div>
    </div>
  );
}
