import { createServerSupabase } from '@/lib/supabase/server';
import { ProjectsClient } from '@/components/scrum/projects-client';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Proyectos' };

export default async function ProjectsPage() {
  const supabase = await createServerSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: workspaceMember } = await supabase
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', session.user.id)
    .eq('is_active', true)
    .limit(1)
    .single();

  const workspaceId = workspaceMember?.workspace_id || '';

  const { data: projects } = await supabase
    .from('projects')
    .select('*, workspace_members!owner_id(profiles(full_name, avatar_url))')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });

  return <ProjectsClient projects={projects || []} workspaceId={workspaceId} userId={session.user.id} />;
}
