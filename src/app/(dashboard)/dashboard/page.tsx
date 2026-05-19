import { createServerSupabase } from '@/lib/supabase/server';
import { DashboardClient } from '@/components/ai/dashboard-client';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardPage() {
  const supabase = await createServerSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;

  const [
    { data: profile },
    { data: workspaceMember },
    { data: activeSprints },
    { data: myTasks },
    { data: upcomingMeetings },
    { data: recentNotifications },
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', session.user.id).single(),
    supabase.from('workspace_members').select('*, workspaces(*)').eq('user_id', session.user.id).eq('is_active', true).limit(1).single(),
    supabase.from('sprints').select('*, projects(name, color, icon)').eq('status', 'active').limit(5),
    supabase.from('tasks').select('*, projects(name, key), sprints(name)').eq('assignee_id', session.user.id).not('status', 'in', '["done","cancelled"]').order('priority', { ascending: true }).limit(10),
    supabase.from('meetings').select('*').gte('scheduled_start', new Date().toISOString()).order('scheduled_start', { ascending: true }).limit(5),
    supabase.from('notifications').select('*').eq('user_id', session.user.id).eq('is_read', false).order('created_at', { ascending: false }).limit(5),
  ]);

  const workspace = workspaceMember?.workspaces;

  return (
    <DashboardClient
      user={profile}
      workspace={workspace as Record<string, unknown>}
      activeSprints={activeSprints || []}
      myTasks={myTasks || []}
      upcomingMeetings={upcomingMeetings || []}
      notifications={recentNotifications || []}
    />
  );
}
