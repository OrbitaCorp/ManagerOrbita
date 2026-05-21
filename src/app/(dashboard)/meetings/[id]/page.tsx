import { createServerSupabase } from '@/lib/supabase/server';
import { MeetingsClient } from '@/components/meetings/meetings-client';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Reunión' };

export default async function MeetingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceMember } = await supabase
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .single();

  const workspaceId = workspaceMember?.workspace_id;

  // Verify the meeting exists and belongs to this workspace
  const { data: targetMeeting } = await supabase
    .from('meetings')
    .select('id')
    .eq('id', id)
    .eq('workspace_id', workspaceId || '')
    .single();

  if (!targetMeeting) notFound();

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
      userId={user.id}
      initialSelectedMeetingId={id}
    />
  );
}
