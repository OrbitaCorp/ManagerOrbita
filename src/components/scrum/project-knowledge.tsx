'use client';

import { useState, useRef, useCallback } from 'react';
import {
  FileText, StickyNote, Mic, Zap, Trash2, Plus,
  Upload, X, ChevronDown, ChevronRight, ExternalLink,
  BookOpen, Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { formatRelative } from '@/lib/utils';

// ─── Types ────────────────────────────────────────────────────────────────────

interface KnowledgeEntry {
  id: string;
  type: 'note' | 'document' | 'meeting_summary' | 'sprint_summary' | 'context';
  title: string;
  content: string;
  source: string;
  file_url?: string;
  file_name?: string;
  created_at: string;
}

interface Props {
  projectId: string;
  workspaceId: string;
  initialEntries: KnowledgeEntry[];
  workspaceAiContext?: string;
}

// ─── Config ───────────────────────────────────────────────────────────────────

const TYPE_CONFIG = {
  note: { label: 'Nota', icon: StickyNote, color: 'text-amber-400', bg: 'bg-amber-400/10' },
  document: { label: 'Documento', icon: FileText, color: 'text-blue-400', bg: 'bg-blue-400/10' },
  meeting_summary: { label: 'Reunión', icon: Mic, color: 'text-purple-400', bg: 'bg-purple-400/10' },
  sprint_summary: { label: 'Sprint', icon: Zap, color: 'text-emerald-400', bg: 'bg-emerald-400/10' },
  context: { label: 'Contexto', icon: BookOpen, color: 'text-indigo-400', bg: 'bg-indigo-400/10' },
};

// ─── Entry card ───────────────────────────────────────────────────────────────

function EntryCard({ entry, onDelete }: { entry: KnowledgeEntry; onDelete: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const cfg = TYPE_CONFIG[entry.type] || TYPE_CONFIG.note;
  const Icon = cfg.icon;
  const preview = entry.content.slice(0, 180);
  const hasMore = entry.content.length > 180;

  const handleDelete = async () => {
    if (!confirm('¿Eliminar esta entrada?')) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/knowledge/${entry.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error();
      onDelete(entry.id);
      toast.success('Entrada eliminada');
    } catch {
      toast.error('Error al eliminar');
      setDeleting(false);
    }
  };

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden hover:border-border/80 transition-colors">
      {/* Header */}
      <div
        className="flex items-start gap-3 p-4 cursor-pointer"
        onClick={() => setExpanded(v => !v)}
      >
        <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5', cfg.bg)}>
          <Icon size={14} className={cfg.color} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <span className={cn('text-[10px] font-semibold uppercase tracking-wide', cfg.color)}>
              {cfg.label}
            </span>
            {entry.source === 'meeting' && (
              <span className="text-[10px] text-muted-foreground">· auto-guardado</span>
            )}
          </div>
          <p className="text-sm font-medium text-foreground truncate">{entry.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{formatRelative(entry.created_at)}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {entry.file_url && (
            <a
              href={entry.file_url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={e => e.stopPropagation()}
              className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg transition-colors"
              title="Abrir archivo"
            >
              <ExternalLink size={12} />
            </a>
          )}
          <button
            onClick={e => { e.stopPropagation(); handleDelete(); }}
            disabled={deleting}
            className="p-1.5 text-muted-foreground hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
          >
            <Trash2 size={12} />
          </button>
          {expanded ? <ChevronDown size={13} className="text-muted-foreground" /> : <ChevronRight size={13} className="text-muted-foreground" />}
        </div>
      </div>

      {/* Content */}
      {expanded && (
        <div className="px-4 pb-4 pt-0">
          <div className="bg-muted/30 rounded-lg p-3 text-sm text-muted-foreground whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
            {entry.content}
          </div>
        </div>
      )}
      {!expanded && (
        <div className="px-4 pb-3">
          <p className="text-xs text-muted-foreground/70 leading-relaxed">
            {preview}{hasMore && '...'}
          </p>
        </div>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ProjectKnowledge({ projectId, workspaceId, initialEntries, workspaceAiContext }: Props) {
  const [entries, setEntries] = useState<KnowledgeEntry[]>(initialEntries);
  const [showNewNote, setShowNewNote] = useState(false);
  const [newNote, setNewNote] = useState({ title: '', content: '', type: 'note' as KnowledgeEntry['type'] });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [filter, setFilter] = useState<string>('all');
  const [aiContext, setAiContext] = useState(workspaceAiContext || '');
  const [savingContext, setSavingContext] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = filter === 'all' ? entries : entries.filter(e => e.type === filter);

  const handleSaveNote = async () => {
    if (!newNote.title.trim() || !newNote.content.trim()) {
      return toast.error('Completá el título y el contenido');
    }
    setSaving(true);
    try {
      const res = await fetch('/api/knowledge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newNote, projectId, workspaceId }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      const entry = await res.json();
      setEntries(prev => [entry, ...prev]);
      setNewNote({ title: '', content: '', type: 'note' });
      setShowNewNote(false);
      toast.success('Entrada guardada');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('projectId', projectId);
      formData.append('workspaceId', workspaceId);
      formData.append('title', file.name.replace(/\.[^.]+$/, ''));

      const res = await fetch('/api/knowledge/upload', { method: 'POST', body: formData });
      if (!res.ok) throw new Error((await res.json()).error);
      const entry = await res.json();
      setEntries(prev => [entry, ...prev]);
      toast.success(`"${file.name}" procesado y guardado`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al subir archivo');
    } finally {
      setUploading(false);
    }
  }, [projectId, workspaceId]);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    handleUpload(e.dataTransfer.files);
  };

  const handleSaveContext = async () => {
    setSavingContext(true);
    try {
      const res = await fetch('/api/workspace', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId, ai_context: aiContext }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Contexto de empresa guardado. La IA usará esta información en todos los proyectos.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al guardar');
    } finally {
      setSavingContext(false);
    }
  };

  const counts = {
    all: entries.length,
    note: entries.filter(e => e.type === 'note').length,
    document: entries.filter(e => e.type === 'document').length,
    meeting_summary: entries.filter(e => e.type === 'meeting_summary').length,
    sprint_summary: entries.filter(e => e.type === 'sprint_summary').length,
  };

  return (
    <div className="flex gap-6 h-full">
      {/* Main content */}
      <div className="flex-1 min-w-0 space-y-4">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-3">
          {/* Filters */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {([
              ['all', 'Todo'],
              ['note', 'Notas'],
              ['document', 'Documentos'],
              ['meeting_summary', 'Reuniones'],
              ['sprint_summary', 'Sprints'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setFilter(key)}
                className={cn(
                  'text-xs px-2.5 py-1 rounded-lg transition-colors',
                  filter === key
                    ? 'bg-indigo-500/20 text-indigo-400 font-medium'
                    : 'text-muted-foreground hover:bg-muted'
                )}
              >
                {label}
                {counts[key as keyof typeof counts] > 0 && (
                  <span className="ml-1 opacity-60">{counts[key as keyof typeof counts]}</span>
                )}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowNewNote(v => !v)}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors"
            >
              <Plus size={12} />
              Nueva nota
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted transition-colors text-muted-foreground disabled:opacity-50"
            >
              <Upload size={12} />
              {uploading ? 'Subiendo...' : 'Subir archivo'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".txt,.md,.pdf,.docx,.doc"
              onChange={e => handleUpload(e.target.files)}
            />
          </div>
        </div>

        {/* New note form */}
        {showNewNote && (
          <div className="bg-card border border-indigo-500/30 rounded-xl p-4 space-y-3">
            <div className="flex items-center gap-3">
              <input
                autoFocus
                value={newNote.title}
                onChange={e => setNewNote(p => ({ ...p, title: e.target.value }))}
                placeholder="Título de la entrada..."
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <select
                value={newNote.type}
                onChange={e => setNewNote(p => ({ ...p, type: e.target.value as KnowledgeEntry['type'] }))}
                className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none text-muted-foreground"
              >
                <option value="note">📝 Nota</option>
                <option value="document">📄 Documento</option>
                <option value="context">🏢 Contexto</option>
              </select>
            </div>
            <textarea
              value={newNote.content}
              onChange={e => setNewNote(p => ({ ...p, content: e.target.value }))}
              placeholder="Escribí el contenido. Puede ser decisiones del proyecto, contexto técnico, objetivos, cualquier cosa relevante para la IA..."
              rows={6}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setShowNewNote(false); setNewNote({ title: '', content: '', type: 'note' }); }}
                className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted text-muted-foreground"
              >
                Cancelar
              </button>
              <button
                onClick={handleSaveNote}
                disabled={saving}
                className="flex items-center gap-1.5 px-4 py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                <Sparkles size={10} />
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        )}

        {/* Drop zone */}
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={cn(
            'border-2 border-dashed rounded-xl p-4 text-center transition-all',
            dragOver
              ? 'border-indigo-500 bg-indigo-500/5 scale-[1.01]'
              : 'border-border/50 hover:border-border',
          )}
        >
          <p className="text-xs text-muted-foreground">
            {uploading ? '⏳ Procesando archivo...' : 'Arrastrá archivos acá (.pdf, .docx, .txt, .md) — el texto se extrae automáticamente'}
          </p>
        </div>

        {/* Entries list */}
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <BookOpen size={32} className="mx-auto text-muted-foreground/30 mb-3" />
            <p className="text-sm text-muted-foreground">
              {filter === 'all' ? 'Todavía no hay entradas en el repositorio' : `No hay entradas de tipo "${filter}"`}
            </p>
            <p className="text-xs text-muted-foreground/60 mt-1">
              Agregá notas, documentos o subí archivos. La IA los usará como contexto.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map(entry => (
              <EntryCard
                key={entry.id}
                entry={entry}
                onDelete={id => setEntries(prev => prev.filter(e => e.id !== id))}
              />
            ))}
          </div>
        )}
      </div>

      {/* Sidebar: Company context */}
      <div className="w-72 flex-shrink-0 space-y-4">
        {/* AI context info box */}
        <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles size={13} className="text-indigo-400" />
            <span className="text-xs font-semibold text-indigo-400">Cómo usa la IA esto</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Todo lo que guardás acá se inyecta automáticamente en el contexto de la IA antes de cada respuesta. Las reuniones y sprints se guardan solos.
          </p>
        </div>

        {/* Orbita context — hardcoded info */}
        <div className="bg-indigo-500/5 border border-indigo-500/20 rounded-xl p-4 space-y-2">
          <div className="flex items-center gap-2">
            <BookOpen size={13} className="text-indigo-400" />
            <span className="text-xs font-semibold text-indigo-400">Contexto base (siempre activo)</span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Orbi ya conoce qué es Orbita, todos los proyectos del workspace y su estado. Eso está inyectado automáticamente en cada conversación.
          </p>
        </div>

        {/* Extra workspace context */}
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <BookOpen size={13} className="text-muted-foreground" />
            <span className="text-xs font-semibold text-foreground">Contexto adicional del workspace</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Información extra para la IA: decisiones de arquitectura, convenciones del equipo, stack tecnológico, etc.
          </p>
          <textarea
            value={aiContext}
            onChange={e => setAiContext(e.target.value)}
            rows={5}
            placeholder="Ej: El stack es Next.js + Supabase + Tailwind. Usamos Vercel para deployar. El diseño sigue la guía de Shadcn. Las APIs usan el patrón MCP..."
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/30 leading-relaxed"
          />
          <button
            onClick={handleSaveContext}
            disabled={savingContext}
            className="w-full py-1.5 text-xs bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            {savingContext ? 'Guardando...' : 'Guardar'}
          </button>
        </div>

        {/* Stats */}
        <div className="bg-card border border-border rounded-xl p-4">
          <p className="text-xs font-semibold text-foreground mb-3">Resumen</p>
          <div className="space-y-2">
            {Object.entries(TYPE_CONFIG).map(([key, cfg]) => {
              const Icon = cfg.icon;
              const count = entries.filter(e => e.type === key).length;
              return (
                <div key={key} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Icon size={11} className={cfg.color} />
                    <span className="text-xs text-muted-foreground">{cfg.label}</span>
                  </div>
                  <span className="text-xs font-medium text-foreground">{count}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
