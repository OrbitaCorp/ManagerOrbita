import { createServerSupabase } from '@/lib/supabase/server';
import { AnalyticsClient } from '@/components/analytics/analytics-client';
import { Metadata } from 'next';

export const metadata: Metadata = { title: 'Analytics' };

export default async function AnalyticsPage() {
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

  const [{ data: projects }, { data: recentSprints }, { data: recentReports }] = await Promise.all([
    supabase.from('projects').select('id, name, icon, color, status').eq('workspace_id', workspaceId).eq('status', 'active'),
    supabase.from('sprints').select('*').in('project_id', []).order('sprint_number', { ascending: false }).limit(10),
    supabase.from('reports').select('*').eq('workspace_id', workspaceId).order('created_at', { ascending: false }).limit(10),
  ]);

  return (
    <AnalyticsClient
      workspaceId={workspaceId}
      projects={projects || []}
      recentSprints={recentSprints || []}
      recentReports={recentReports || []}
    />
  );
}
