'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Save, Trash2, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';

const COLORS = [
  '#6366f1', '#8b5cf6', '#ec4899', '#ef4444',
  '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#0ea5e9', '#64748b',
];

const ICONS = ['🚀', '⚡', '🔥', '💎', '🎯', '🛠️', '📱', '🌐', '🤖', '🎨', '📊', '🔒'];

interface Project {
  id: string;
  name: string;
  description?: string;
  color?: string;
  icon?: string;
}

export function ProjectSettingsClient({ project }: { project: Project }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: project.name || '',
    description: project.description || '',
    color: project.color || '#6366f1',
    icon: project.icon || '🚀',
  });
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    if (!form.name.trim()) return toast.error('El nombre es requerido');
    setSaving(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Proyecto actualizado');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (deleteConfirm !== form.name) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${project.id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Proyecto eliminado');
      router.push('/projects');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al eliminar');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Preview */}
      <div className="bg-card border border-border rounded-xl p-5 flex items-center gap-4">
        <div
          className="w-14 h-14 rounded-2xl flex items-center justify-center text-2xl flex-shrink-0"
          style={{ backgroundColor: `${form.color}25` }}
        >
          {form.icon}
        </div>
        <div>
          <p className="font-semibold text-foreground">{form.name || 'Nombre del proyecto'}</p>
          <p className="text-sm text-muted-foreground">{form.description || 'Sin descripción'}</p>
        </div>
        <div className="ml-auto w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: form.color }} />
      </div>

      {/* General settings */}
      <div className="bg-card border border-border rounded-xl p-6 space-y-5">
        <h2 className="text-sm font-semibold text-foreground">General</h2>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">
            Nombre del proyecto
          </label>
          <input
            value={form.name}
            onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50"
            placeholder="Mi proyecto"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5 uppercase tracking-wide">
            Descripción
          </label>
          <textarea
            value={form.description}
            onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
            rows={3}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500/50"
            placeholder="Describe el objetivo del proyecto..."
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
            Ícono
          </label>
          <div className="flex flex-wrap gap-2">
            {ICONS.map(icon => (
              <button
                key={icon}
                onClick={() => setForm(p => ({ ...p, icon }))}
                className={cn(
                  'w-10 h-10 text-xl rounded-xl flex items-center justify-center border-2 transition-all hover:scale-110',
                  form.icon === icon
                    ? 'border-indigo-500 bg-indigo-500/10 scale-110'
                    : 'border-transparent hover:border-border bg-muted/50'
                )}
              >
                {icon}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
            Color
          </label>
          <div className="flex flex-wrap gap-3">
            {COLORS.map(color => (
              <button
                key={color}
                onClick={() => setForm(p => ({ ...p, color }))}
                className={cn(
                  'w-8 h-8 rounded-full border-2 transition-all hover:scale-110',
                  form.color === color ? 'border-white shadow-lg scale-125' : 'border-transparent'
                )}
                style={{ backgroundColor: color }}
                title={color}
              />
            ))}
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-border">
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors disabled:opacity-50"
          >
            <Save size={14} />
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </div>

      {/* Danger zone */}
      <div className="border border-red-500/25 rounded-xl p-6 space-y-4 bg-red-500/5">
        <div className="flex items-center gap-2">
          <AlertTriangle size={15} className="text-red-400" />
          <h2 className="text-sm font-semibold text-red-400">Zona de peligro</h2>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">
          Eliminar este proyecto borrará permanentemente todos los sprints, tareas y datos asociados.
          <strong className="text-foreground"> Esta acción no se puede deshacer.</strong>
        </p>

        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1.5">
            Escribe <span className="font-semibold text-foreground">{form.name}</span> para confirmar
          </label>
          <input
            value={deleteConfirm}
            onChange={e => setDeleteConfirm(e.target.value)}
            className="w-full px-3 py-2 bg-background border border-red-500/30 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500/30"
            placeholder={form.name}
          />
        </div>

        <button
          onClick={handleDelete}
          disabled={deleteConfirm !== form.name || deleting}
          className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Trash2 size={14} />
          {deleting ? 'Eliminando...' : 'Eliminar proyecto permanentemente'}
        </button>
      </div>
    </div>
  );
}
