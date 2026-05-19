'use client';

import { useState } from 'react';
import Link from 'next/link';
import { FolderKanban, Plus, Zap, Users, Calendar, ArrowRight, MoreHorizontal, Target } from 'lucide-react';
import { cn, generateSlug } from '@/lib/utils';
import { createClientSupabase } from '@/lib/supabase/client';
import { toast } from 'sonner';

interface Project {
  id: string;
  name: string;
  key: string;
  description?: string;
  icon: string;
  color: string;
  status: string;
  methodology: string;
  owner_id?: string;
  target_date?: string;
  created_at: string;
}

const ICONS = ['📁', '🚀', '💻', '🎨', '📱', '🔧', '🌐', '⚡', '🎯', '📊', '🤖', '🛡️'];
const COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6'];

interface ProjectsClientProps {
  projects: Project[];
  workspaceId: string;
  userId: string;
}

export function ProjectsClient({ projects: initialProjects, workspaceId, userId }: ProjectsClientProps) {
  const [projects, setProjects] = useState(initialProjects);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', icon: '🚀', color: '#6366f1', methodology: 'scrum' });
  const supabase = createClientSupabase();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const key = form.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 4);
    const { data: project, error } = await supabase.from('projects').insert({
      workspace_id: workspaceId,
      name: form.name,
      key,
      description: form.description,
      icon: form.icon,
      color: form.color,
      methodology: form.methodology,
      owner_id: userId,
      status: 'active',
    }).select().single();

    if (error) { toast.error('Error al crear proyecto'); setLoading(false); return; }

    // Add user as project member
    await supabase.from('project_members').insert({ project_id: project.id, user_id: userId, role: 'owner' });

    // Create default AI channel for project
    await supabase.from('chat_channels').insert({
      workspace_id: workspaceId,
      project_id: project.id,
      name: `${form.name} - General`,
      type: 'project',
      created_by: userId,
    });

    setProjects(prev => [project, ...prev]);
    setShowForm(false);
    setForm({ name: '', description: '', icon: '🚀', color: '#6366f1', methodology: 'scrum' });
    toast.success(`Proyecto "${project.name}" creado`);
    setLoading(false);
  };

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
    paused: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300',
    completed: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
    archived: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FolderKanban size={24} className="text-indigo-400" />
            Proyectos
          </h1>
          <p className="text-muted-foreground text-sm">{projects.length} proyecto{projects.length !== 1 ? 's' : ''}</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-2 px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 transition-colors">
          <Plus size={16} />
          Nuevo proyecto
        </button>
      </div>

      {/* Create Form */}
      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 mb-6 animate-fade-in">
          <h3 className="font-semibold mb-4">Nuevo proyecto</h3>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-medium block mb-1.5">Nombre</label>
                <input type="text" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Mi Proyecto" className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
              </div>
              <div>
                <label className="text-sm font-medium block mb-1.5">Metodología</label>
                <select value={form.methodology} onChange={e => setForm(p => ({ ...p, methodology: e.target.value }))}
                  className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm">
                  <option value="scrum">Scrum</option>
                  <option value="kanban">Kanban</option>
                  <option value="hybrid">Híbrido</option>
                </select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1.5">Descripción</label>
              <input type="text" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
                placeholder="Descripción breve del proyecto" className="w-full px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/50" />
            </div>
            <div>
              <label className="text-sm font-medium block mb-2">Ícono</label>
              <div className="flex gap-2 flex-wrap">
                {ICONS.map(icon => (
                  <button key={icon} type="button" onClick={() => setForm(p => ({ ...p, icon }))}
                    className={cn('w-9 h-9 rounded-lg flex items-center justify-center text-lg hover:bg-muted/50 transition-colors', form.icon === icon && 'bg-indigo-500/20 ring-2 ring-indigo-500/50')}>
                    {icon}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-sm font-medium block mb-2">Color</label>
              <div className="flex gap-2">
                {COLORS.map(color => (
                  <button key={color} type="button" onClick={() => setForm(p => ({ ...p, color }))}
                    className={cn('w-7 h-7 rounded-full transition-transform hover:scale-110', form.color === color && 'ring-2 ring-offset-2 ring-offset-background scale-110')}
                    style={{ backgroundColor: color }} />
                ))}
              </div>
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={loading} className="flex-1 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600 disabled:opacity-60">
                {loading ? 'Creando...' : 'Crear proyecto'}
              </button>
              <button type="button" onClick={() => setShowForm(false)} className="px-4 border border-border rounded-lg text-sm hover:bg-muted/50">
                Cancelar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Projects Grid */}
      {projects.length === 0 ? (
        <div className="text-center py-16">
          <FolderKanban size={48} className="text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold mb-2">Sin proyectos</h3>
          <p className="text-muted-foreground text-sm mb-4">Crea tu primer proyecto para empezar</p>
          <button onClick={() => setShowForm(true)} className="px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm font-medium hover:bg-indigo-600">
            Crear proyecto
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map(project => (
            <Link key={project.id} href={`/projects/${project.id}`}>
              <div className="bg-card border border-border rounded-xl p-5 hover:shadow-md hover:border-indigo-500/30 transition-all cursor-pointer group">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
                      style={{ backgroundColor: project.color + '20', border: `2px solid ${project.color}40` }}>
                      {project.icon}
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm group-hover:text-indigo-500 transition-colors">{project.name}</h3>
                      <span className="text-xs text-muted-foreground font-mono">{project.key}</span>
                    </div>
                  </div>
                  <span className={cn('text-xs px-2 py-0.5 rounded-full', statusColors[project.status] || statusColors.active)}>
                    {project.status}
                  </span>
                </div>

                {project.description && (
                  <p className="text-xs text-muted-foreground mb-3 line-clamp-2">{project.description}</p>
                )}

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Target size={11} />
                      {project.methodology}
                    </span>
                  </div>
                  <ArrowRight size={14} className="text-muted-foreground group-hover:text-indigo-500 group-hover:translate-x-1 transition-all" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
