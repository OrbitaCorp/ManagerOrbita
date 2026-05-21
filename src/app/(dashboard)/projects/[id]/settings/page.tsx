import { createServerSupabase } from '@/lib/supabase/server';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Settings } from 'lucide-react';
import { ProjectSettingsClient } from '@/components/scrum/project-settings-client';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Configuración del proyecto' };

export default async function ProjectSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: project } = await supabase
    .from('projects')
    .select('id, name, description, color, icon, workspace_id, owner_id')
    .eq('id', id)
    .single();

  if (!project) notFound();

  return (
    <div className="max-w-2xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <Link
          href={`/projects/${id}`}
          className="p-2 hover:bg-muted rounded-lg transition-colors text-muted-foreground"
        >
          <ArrowLeft size={16} />
        </Link>
        <div className="flex items-center gap-2">
          <Settings size={18} className="text-muted-foreground" />
          <div>
            <h1 className="text-lg font-bold text-foreground">Configuración</h1>
            <p className="text-xs text-muted-foreground">{project.name}</p>
          </div>
        </div>
      </div>

      <ProjectSettingsClient project={project} />
    </div>
  );
}
