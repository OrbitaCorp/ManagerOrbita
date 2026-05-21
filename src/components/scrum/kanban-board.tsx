'use client';

import { useState, useCallback, useEffect } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { Plus, Sparkles, Clock, Zap, AlertCircle, ChevronDown } from 'lucide-react';
import { cn, getPriorityColor, getInitials } from '@/lib/utils';
import { toast } from 'sonner';

// ─── Column definitions ───────────────────────────────────────────────────────

const COLUMNS = [
  {
    id: 'backlog',
    label: 'Backlog',
    headerColor: 'text-slate-400',
    dotColor: 'bg-slate-400',
    dropBg: 'bg-slate-400/5',
  },
  {
    id: 'todo',
    label: 'Por hacer',
    headerColor: 'text-blue-400',
    dotColor: 'bg-blue-400',
    dropBg: 'bg-blue-400/5',
  },
  {
    id: 'in_progress',
    label: 'En progreso',
    headerColor: 'text-amber-400',
    dotColor: 'bg-amber-400',
    dropBg: 'bg-amber-400/5',
  },
  {
    id: 'in_review',
    label: 'En revisión',
    headerColor: 'text-purple-400',
    dotColor: 'bg-purple-400',
    dropBg: 'bg-purple-400/5',
  },
  {
    id: 'done',
    label: 'Completado',
    headerColor: 'text-emerald-400',
    dotColor: 'bg-emerald-400',
    dropBg: 'bg-emerald-400/5',
  },
];

// ─── Task type config ─────────────────────────────────────────────────────────

const TASK_TYPES = [
  { id: 'feature', label: 'Feature', color: 'bg-blue-500/15 text-blue-400', border: 'border-l-blue-500' },
  { id: 'bug', label: 'Bug', color: 'bg-red-500/15 text-red-400', border: 'border-l-red-500' },
  { id: 'improvement', label: 'Mejora', color: 'bg-emerald-500/15 text-emerald-400', border: 'border-l-emerald-500' },
  { id: 'story', label: 'Historia', color: 'bg-purple-500/15 text-purple-400', border: 'border-l-purple-500' },
  { id: 'chore', label: 'Tarea', color: 'bg-slate-500/15 text-slate-400', border: 'border-l-slate-400' },
  { id: 'test', label: 'Test', color: 'bg-amber-500/15 text-amber-400', border: 'border-l-amber-500' },
];

const PRIORITIES = [
  { id: 'critical', label: 'Crítica', dot: 'bg-red-500' },
  { id: 'high', label: 'Alta', dot: 'bg-orange-500' },
  { id: 'medium', label: 'Media', dot: 'bg-yellow-500' },
  { id: 'low', label: 'Baja', dot: 'bg-blue-400' },
];

function getTaskType(task: Task) {
  const firstLabel = task.labels?.[0];
  return TASK_TYPES.find(t => t.id === firstLabel) || TASK_TYPES[4]; // default: chore
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Task {
  id: string;
  title: string;
  status: string;
  priority: string;
  story_points?: number;
  assignee_id?: string;
  due_date?: string;
  ai_generated?: boolean;
  blocked_by?: string[];
  profiles?: { full_name: string; avatar_url?: string } | null;
  labels?: string[];
  description?: string;
}

interface KanbanBoardProps {
  tasks: Task[];
  sprintId: string;
  projectId: string;
  workspaceId: string;
  onTaskMove?: (taskId: string, newStatus: string) => void;
  onTaskCreate?: (title: string, status: string) => void;
}

// ─── Task card ────────────────────────────────────────────────────────────────

function TaskCard({ task, isDragging }: { task: Task; isDragging: boolean }) {
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const taskType = getTaskType(task);
  const isOverdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== 'done';
  const priorityDot = PRIORITIES.find(p => p.id === task.priority)?.dot || 'bg-slate-400';

  return (
    <div
      className={cn(
        'bg-card border border-border rounded-xl p-3.5 border-l-4 transition-all select-none',
        taskType.border,
        isDragging && 'shadow-2xl ring-2 ring-indigo-500/30 rotate-[1deg] scale-[1.02]',
        task.status === 'done' && 'opacity-70',
      )}
    >
      {/* Type + badges row */}
      <div className="flex items-center gap-1.5 mb-2.5 flex-wrap">
        <span className={cn('text-[10px] font-semibold px-1.5 py-0.5 rounded-md', taskType.color)}>
          {taskType.label}
        </span>
        {task.ai_generated && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-indigo-500/15 text-indigo-400 flex items-center gap-0.5">
            <Sparkles size={8} />
            IA
          </span>
        )}
        {task.blocked_by && task.blocked_by.length > 0 && (
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-400 flex items-center gap-0.5">
            <AlertCircle size={8} />
            Bloqueada
          </span>
        )}
        {/* Priority dot */}
        <span className="ml-auto flex items-center gap-1">
          <span className={cn('w-2 h-2 rounded-full flex-shrink-0', priorityDot)} title={task.priority} />
        </span>
      </div>

      {/* Title */}
      <p className={cn(
        'text-sm font-medium text-foreground leading-snug mb-3',
        task.status === 'done' && 'line-through text-muted-foreground'
      )}>
        {task.title}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          {task.story_points != null && (
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground font-medium">
              <Zap size={10} className="text-amber-400" />
              {task.story_points}
            </span>
          )}
          {task.due_date && (
            <span className={cn(
              'flex items-center gap-1 text-[11px] font-medium',
              isOverdue ? 'text-red-400' : 'text-muted-foreground'
            )}>
              <Clock size={10} />
              {new Date(task.due_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
            </span>
          )}
        </div>

        {/* Assignee avatar or quick status */}
        <div className="flex items-center gap-1.5">
          {/* Quick status change */}
          <div className="relative">
            <button
              onClick={e => { e.stopPropagation(); setShowStatusMenu(v => !v); }}
              className="text-[10px] text-muted-foreground hover:text-foreground flex items-center gap-0.5 px-1.5 py-0.5 rounded hover:bg-muted transition-colors"
            >
              <ChevronDown size={9} />
            </button>
            {showStatusMenu && (
              <div
                className="absolute right-0 bottom-full mb-1 bg-popover border border-border rounded-lg shadow-lg z-50 overflow-hidden min-w-[130px]"
                onMouseLeave={() => setShowStatusMenu(false)}
              >
                {COLUMNS.map(col => (
                  <StatusMenuItem
                    key={col.id}
                    col={col}
                    taskId={task.id}
                    active={task.status === col.id}
                    onClose={() => setShowStatusMenu(false)}
                  />
                ))}
              </div>
            )}
          </div>

          {task.profiles?.full_name && (
            <div
              className="w-6 h-6 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-[10px] font-semibold flex-shrink-0 ring-1 ring-border"
              title={task.profiles.full_name}
            >
              {task.profiles.avatar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={task.profiles.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
              ) : (
                getInitials(task.profiles.full_name)
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusMenuItem({
  col, taskId, active, onClose
}: {
  col: typeof COLUMNS[0];
  taskId: string;
  active: boolean;
  onClose: () => void;
}) {
  return (
    <button
      onClick={() => {
        document.dispatchEvent(new CustomEvent('kanban:quickmove', { detail: { taskId, newStatus: col.id } }));
        onClose();
      }}
      className={cn(
        'w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted transition-colors text-left',
        active && 'bg-muted'
      )}
    >
      <span className={cn('w-2 h-2 rounded-full flex-shrink-0', col.dotColor)} />
      <span className={active ? 'font-semibold text-foreground' : 'text-muted-foreground'}>{col.label}</span>
    </button>
  );
}

// ─── Add task form ────────────────────────────────────────────────────────────

function AddTaskForm({
  status,
  onAdd,
  onCancel,
}: {
  status: string;
  onAdd: (title: string, type: string, priority: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('feature');
  const [priority, setPriority] = useState('medium');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    if (!title.trim()) return;
    setLoading(true);
    await onAdd(title, type, priority);
    setLoading(false);
  };

  return (
    <div className="bg-card border border-indigo-500/40 rounded-xl p-3 space-y-2.5 shadow-lg">
      <textarea
        autoFocus
        value={title}
        onChange={e => setTitle(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
          if (e.key === 'Escape') onCancel();
        }}
        placeholder="Título de la tarea..."
        rows={2}
        className="w-full text-sm bg-transparent resize-none focus:outline-none text-foreground placeholder:text-muted-foreground/60"
      />

      {/* Type selector */}
      <div className="flex flex-wrap gap-1">
        {TASK_TYPES.map(t => (
          <button
            key={t.id}
            onClick={() => setType(t.id)}
            className={cn(
              'text-[10px] font-semibold px-2 py-0.5 rounded-md transition-all',
              type === t.id ? t.color : 'bg-muted/60 text-muted-foreground hover:bg-muted'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Priority selector */}
      <div className="flex gap-1">
        {PRIORITIES.map(p => (
          <button
            key={p.id}
            onClick={() => setPriority(p.id)}
            className={cn(
              'flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-md transition-all',
              priority === p.id ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60'
            )}
          >
            <span className={cn('w-1.5 h-1.5 rounded-full', p.dot)} />
            {p.label}
          </button>
        ))}
      </div>

      <div className="flex gap-2 pt-1">
        <button
          onClick={submit}
          disabled={loading || !title.trim()}
          className="flex-1 py-1.5 text-xs font-medium bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-1"
        >
          <Sparkles size={10} />
          {loading ? 'Creando...' : 'Crear con IA'}
        </button>
        <button
          onClick={onCancel}
          className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted/50 text-muted-foreground transition-colors"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// ─── Main board ───────────────────────────────────────────────────────────────

export function KanbanBoard({ tasks: initialTasks, sprintId, projectId, workspaceId, onTaskMove, onTaskCreate }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [addingInColumn, setAddingInColumn] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Listen for quick-move events from the status dropdown inside cards
  const handleQuickMove = useCallback(async (taskId: string, newStatus: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (!task || task.status === newStatus) return;
    const prevStatus = task.status;
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
    try {
      const res = await fetch('/api/mcp/scrum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'moveTask', taskId, newStatus, workspaceId }),
      });
      if (!res.ok) throw new Error();
      if (onTaskMove) onTaskMove(taskId, newStatus);
    } catch {
      setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: prevStatus } : t));
      toast.error('Error al mover la tarea');
    }
  }, [tasks, workspaceId, onTaskMove]);

  // Global event listener for quick-move
  useEffect(() => {
    const handler = (e: Event) => {
      const { taskId, newStatus } = (e as CustomEvent).detail;
      handleQuickMove(taskId, newStatus);
    };
    document.addEventListener('kanban:quickmove', handler);
    return () => document.removeEventListener('kanban:quickmove', handler);
  }, [handleQuickMove]);

  const onDragEnd = useCallback(async (result: DropResult) => {
    const { destination, source, draggableId } = result;
    if (!destination || (destination.droppableId === source.droppableId && destination.index === source.index)) return;
    const newStatus = destination.droppableId;
    setTasks(prev => prev.map(t => t.id === draggableId ? { ...t, status: newStatus } : t));
    try {
      const res = await fetch('/api/mcp/scrum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'moveTask', taskId: draggableId, newStatus, workspaceId }),
      });
      if (!res.ok) throw new Error();
      if (onTaskMove) onTaskMove(draggableId, newStatus);
    } catch {
      setTasks(prev => prev.map(t => t.id === draggableId ? { ...t, status: source.droppableId } : t));
      toast.error('Error al mover la tarea');
    }
  }, [workspaceId, onTaskMove]);

  const handleAddTask = async (status: string, title: string, type: string, priority: string) => {
    try {
      const res = await fetch('/api/mcp/scrum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'createTask',
          title,
          status,
          sprintId: sprintId || undefined,
          projectId,
          workspaceId,
          priority,
          labels: [type],
          aiEnhance: true,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Error al crear tarea');
      }
      const { task } = await res.json();
      setTasks(prev => [...prev, { ...task, labels: [type] }]);
      setAddingInColumn(null);
      toast.success('Tarea creada', { description: task.title });
      if (onTaskCreate) onTaskCreate(task.title, status);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al crear tarea');
    }
  };

  const handleAISuggest = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'Detecta y sugiere las tareas más importantes para el sprint actual basado en el backlog',
          workspaceId, projectId, sprintId,
        }),
      });
      const data = await res.json();
      toast.success('IA sugirió tareas', { description: data.response?.slice(0, 120) });
    } catch {
      toast.error('Error al generar sugerencias');
    } finally {
      setAiLoading(false);
    }
  };

  const tasksByStatus = COLUMNS.reduce((acc, col) => {
    acc[col.id] = tasks.filter(t => t.status === col.id);
    return acc;
  }, {} as Record<string, Task[]>);

  const totalTasks = tasks.length;
  const doneTasks = tasksByStatus['done']?.length || 0;

  return (
    <div className="flex flex-col h-full px-4 pt-3">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-3">
          {/* Progress bar */}
          <div className="flex items-center gap-2">
            <div className="w-32 h-1.5 bg-muted rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
                style={{ width: totalTasks > 0 ? `${(doneTasks / totalTasks) * 100}%` : '0%' }}
              />
            </div>
            <span className="text-xs text-muted-foreground">
              {doneTasks}/{totalTasks}
            </span>
          </div>
          <div className="h-4 w-px bg-border" />
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            {COLUMNS.map(col => tasksByStatus[col.id]?.length > 0 && (
              <span key={col.id} className={cn('flex items-center gap-1', col.headerColor)}>
                <span className={cn('w-1.5 h-1.5 rounded-full', col.dotColor)} />
                {tasksByStatus[col.id].length}
              </span>
            ))}
          </div>
        </div>

        <button
          onClick={handleAISuggest}
          disabled={aiLoading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs bg-indigo-500/10 border border-indigo-500/25 text-indigo-400 rounded-lg hover:bg-indigo-500/20 transition-colors disabled:opacity-50"
        >
          <Sparkles size={11} />
          {aiLoading ? 'Analizando...' : 'IA sugiere tareas'}
        </button>
      </div>

      {/* Board */}
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-4 flex-1 min-h-0">
          {COLUMNS.map(col => {
            const colTasks = tasksByStatus[col.id] || [];
            return (
              <div
                key={col.id}
                className="flex flex-col flex-shrink-0 w-[272px]"
              >
                {/* Column header */}
                <div className="flex items-center justify-between mb-3 px-1">
                  <div className="flex items-center gap-2">
                    <span className={cn('w-2.5 h-2.5 rounded-full', col.dotColor)} />
                    <h3 className={cn('text-xs font-semibold uppercase tracking-wider', col.headerColor)}>
                      {col.label}
                    </h3>
                    <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full font-medium">
                      {colTasks.length}
                    </span>
                  </div>
                  <button
                    onClick={() => setAddingInColumn(col.id === addingInColumn ? null : col.id)}
                    className={cn(
                      'w-6 h-6 flex items-center justify-center rounded-md transition-colors',
                      col.id === addingInColumn
                        ? 'bg-indigo-500/20 text-indigo-400'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                    )}
                  >
                    <Plus size={13} />
                  </button>
                </div>

                {/* Add task form */}
                {addingInColumn === col.id && (
                  <div className="mb-2">
                    <AddTaskForm
                      status={col.id}
                      onAdd={(title, type, priority) => handleAddTask(col.id, title, type, priority)}
                      onCancel={() => setAddingInColumn(null)}
                    />
                  </div>
                )}

                {/* Drop zone */}
                <Droppable droppableId={col.id}>
                  {(provided, snapshot) => (
                    <div
                      ref={provided.innerRef}
                      {...provided.droppableProps}
                      className={cn(
                        'flex-1 min-h-[80px] rounded-xl space-y-2 p-1.5 transition-colors',
                        snapshot.isDraggingOver ? col.dropBg : 'bg-transparent',
                      )}
                    >
                      {colTasks.map((task, index) => (
                        <Draggable key={task.id} draggableId={task.id} index={index}>
                          {(provided, snapshot) => (
                            <div
                              ref={provided.innerRef}
                              {...provided.draggableProps}
                              {...provided.dragHandleProps}
                            >
                              <TaskCard task={task} isDragging={snapshot.isDragging} />
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {provided.placeholder}

                      {/* Empty state */}
                      {colTasks.length === 0 && !snapshot.isDraggingOver && (
                        <div className="flex items-center justify-center h-16 rounded-lg border border-dashed border-border/50">
                          <span className="text-xs text-muted-foreground/40">Sin tareas</span>
                        </div>
                      )}
                    </div>
                  )}
                </Droppable>

                {/* Add button at bottom */}
                <button
                  onClick={() => setAddingInColumn(col.id === addingInColumn ? null : col.id)}
                  className="mt-1 flex items-center gap-1.5 px-2 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors w-full"
                >
                  <Plus size={11} />
                  Agregar tarea
                </button>
              </div>
            );
          })}
        </div>
      </DragDropContext>
    </div>
  );
}
