'use client';

import { useState, useCallback } from 'react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { Plus, MoreHorizontal, Sparkles, Clock, User, AlertCircle, Zap } from 'lucide-react';
import { cn, getPriorityBg, getInitials } from '@/lib/utils';
import { toast } from 'sonner';

const COLUMNS = [
  { id: 'backlog', label: 'Backlog', color: 'border-t-gray-400' },
  { id: 'todo', label: 'Por hacer', color: 'border-t-blue-400' },
  { id: 'in_progress', label: 'En progreso', color: 'border-t-indigo-500' },
  { id: 'in_review', label: 'En revisión', color: 'border-t-purple-500' },
  { id: 'done', label: 'Completado', color: 'border-t-green-500' },
];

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
}

interface KanbanBoardProps {
  tasks: Task[];
  sprintId: string;
  projectId: string;
  workspaceId: string;
  onTaskMove?: (taskId: string, newStatus: string) => void;
  onTaskCreate?: (title: string, status: string) => void;
}

export function KanbanBoard({ tasks: initialTasks, sprintId, projectId, workspaceId, onTaskMove, onTaskCreate }: KanbanBoardProps) {
  const [tasks, setTasks] = useState<Task[]>(initialTasks);
  const [addingInColumn, setAddingInColumn] = useState<string | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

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

  const handleAddTask = async (status: string) => {
    if (!newTaskTitle.trim()) return;

    try {
      const res = await fetch('/api/mcp/scrum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'createTask',
          title: newTaskTitle,
          status,
          sprintId,
          projectId,
          workspaceId,
          aiEnhance: true,
        }),
      });
      if (!res.ok) throw new Error();
      const { task } = await res.json();
      setTasks(prev => [...prev, task]);
      setNewTaskTitle('');
      setAddingInColumn(null);
      toast.success('Tarea creada con IA');
      if (onTaskCreate) onTaskCreate(task.title, status);
    } catch {
      toast.error('Error al crear tarea');
    }
  };

  const handleAICreateTasks = async () => {
    setAiLoading(true);
    try {
      const res = await fetch('/api/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: 'Detecta y crea las tareas más importantes para el sprint actual',
          workspaceId, projectId, sprintId,
        }),
      });
      const data = await res.json();
      toast.success('IA sugirió tareas', { description: data.response?.slice(0, 100) });
    } catch {
      toast.error('Error al generar tareas con IA');
    } finally {
      setAiLoading(false);
    }
  };

  const tasksByStatus = COLUMNS.reduce((acc, col) => {
    acc[col.id] = tasks.filter(t => t.status === col.id);
    return acc;
  }, {} as Record<string, Task[]>);

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          {COLUMNS.map(col => (
            <span key={col.id} className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">{tasksByStatus[col.id]?.length || 0}</span> {col.label}
              {col.id !== 'done' && <span className="mx-1 text-border">·</span>}
            </span>
          ))}
        </div>
        <button
          onClick={handleAICreateTasks}
          disabled={aiLoading}
          className="flex items-center gap-2 px-3 py-1.5 text-xs bg-indigo-500/10 border border-indigo-500/30 text-indigo-500 rounded-lg hover:bg-indigo-500/20 transition-colors disabled:opacity-50"
        >
          <Sparkles size={12} />
          {aiLoading ? 'Generando...' : 'IA sugiere tareas'}
        </button>
      </div>

      {/* Board */}
      <DragDropContext onDragEnd={onDragEnd}>
        <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-thin flex-1">
          {COLUMNS.map(col => (
            <div key={col.id} className={cn('kanban-column border-t-2', col.color)}>
              {/* Column Header */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{col.label}</h3>
                  <span className="text-xs bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full">
                    {tasksByStatus[col.id]?.length || 0}
                  </span>
                </div>
                <button
                  onClick={() => setAddingInColumn(col.id)}
                  className="p-1 text-muted-foreground hover:text-foreground hover:bg-muted rounded transition-colors"
                >
                  <Plus size={14} />
                </button>
              </div>

              {/* Add Task Input */}
              {addingInColumn === col.id && (
                <div className="mb-2 animate-fade-in">
                  <textarea
                    autoFocus
                    value={newTaskTitle}
                    onChange={e => setNewTaskTitle(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddTask(col.id); }
                      if (e.key === 'Escape') { setAddingInColumn(null); setNewTaskTitle(''); }
                    }}
                    placeholder="Título de la tarea..."
                    rows={2}
                    className="w-full px-3 py-2 text-sm bg-background border border-indigo-500/50 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  />
                  <div className="flex gap-2 mt-1.5">
                    <button onClick={() => handleAddTask(col.id)} className="flex-1 py-1.5 text-xs bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 transition-colors">
                      Crear con IA ✨
                    </button>
                    <button onClick={() => { setAddingInColumn(null); setNewTaskTitle(''); }} className="px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted/50">
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              {/* Tasks */}
              <Droppable droppableId={col.id}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={cn('space-y-2 min-h-[100px] rounded-lg transition-colors', snapshot.isDraggingOver && 'drag-over p-1')}
                  >
                    {tasksByStatus[col.id]?.map((task, index) => (
                      <Draggable key={task.id} draggableId={task.id} index={index}>
                        {(provided, snapshot) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className={cn('task-card', snapshot.isDragging && 'shadow-lg ring-2 ring-indigo-500/30 rotate-1')}
                          >
                            {/* Task header */}
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <p className="text-sm font-medium text-foreground leading-snug">{task.title}</p>
                              <button className="text-muted-foreground hover:text-foreground flex-shrink-0 mt-0.5">
                                <MoreHorizontal size={14} />
                              </button>
                            </div>

                            {/* Badges */}
                            <div className="flex flex-wrap gap-1.5 mb-2">
                              <span className={cn('text-xs px-1.5 py-0.5 rounded-full font-medium', getPriorityBg(task.priority))}>
                                {task.priority}
                              </span>
                              {task.ai_generated && (
                                <span className="text-xs px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300 flex items-center gap-1">
                                  <Sparkles size={9} />
                                  IA
                                </span>
                              )}
                              {task.blocked_by && task.blocked_by.length > 0 && (
                                <span className="text-xs px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300 flex items-center gap-1">
                                  <AlertCircle size={9} />
                                  Bloqueada
                                </span>
                              )}
                            </div>

                            {/* Footer */}
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                {task.story_points && (
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Zap size={10} />
                                    {task.story_points}
                                  </span>
                                )}
                                {task.due_date && (
                                  <span className={cn('flex items-center gap-1 text-xs', new Date(task.due_date) < new Date() ? 'text-red-500' : 'text-muted-foreground')}>
                                    <Clock size={10} />
                                    {new Date(task.due_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                                  </span>
                                )}
                              </div>
                              {task.profiles?.full_name && (
                                <div className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-xs font-medium flex-shrink-0"
                                  title={task.profiles.full_name}
                                >
                                  {task.profiles.avatar_url ? (
                                    <img src={task.profiles.avatar_url} alt="" className="w-full h-full rounded-full" />
                                  ) : getInitials(task.profiles.full_name)}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>

              {/* Add Task Button */}
              <button
                onClick={() => setAddingInColumn(col.id)}
                className="w-full mt-2 flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-lg transition-colors"
              >
                <Plus size={12} />
                Agregar tarea
              </button>
            </div>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
