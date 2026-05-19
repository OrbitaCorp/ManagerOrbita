import { createServerSupabase } from '@/lib/supabase/server';
import { MeetingsClient } from '@/components/meetings/meetings-client';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Meetings' };

export default async function MeetingsPage() {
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

  const workspaceId = workspaceMember?.workspace_id;

  const [{ data: meetings }, { data: projects }] = await Promise.all([
    supabase.from('meetings').select('*')
      .eq('workspace_id', workspaceId || '')
      .order('scheduled_start', { ascending: true })
      .limit(50),
    supabase.from('projects').select('id, name, icon, color')
      .eq('workspace_id', workspaceId || '')
      .eq('status', 'active'),
  ]);

  return (
    <MeetingsClient
      meetings={meetings || []}
      projects={projects || []}
      workspaceId={workspaceId || ''}
      userId={session.user.id}
    />
  );
}
