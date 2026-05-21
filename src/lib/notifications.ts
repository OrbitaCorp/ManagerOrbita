import { createServerSupabase } from './supabase/server';

export type NotifType =
  | 'sprint_created'
  | 'task_created'
  | 'task_assigned'
  | 'blocker_detected'
  | 'meeting_created'
  | 'meeting_cancelled'
  | 'risk_detected'
  | 'knowledge_saved'
  | 'ai_action';

export async function createNotification(params: {
  workspaceId: string;
  userId: string;
  title: string;
  body?: string;
  type: NotifType;
  link?: string;
}) {
  try {
    const supabase = await createServerSupabase();
    await supabase.from('notifications').insert({
      workspace_id: params.workspaceId,
      user_id: params.userId,
      title: params.title,
      body: params.body ?? null,
      type: params.type,
      link: params.link ?? null,
      is_read: false,
    });
  } catch { /* non-critical */ }
}

export async function createTeamNotification(params: {
  workspaceId: string;
  userIds: string[];
  title: string;
  body?: string;
  type: NotifType;
  link?: string;
}) {
  if (params.userIds.length === 0) return;
  try {
    const supabase = await createServerSupabase();
    await supabase.from('notifications').insert(
      params.userIds.map(userId => ({
        workspace_id: params.workspaceId,
        user_id: userId,
        title: params.title,
        body: params.body ?? null,
        type: params.type,
        link: params.link ?? null,
        is_read: false,
      }))
    );
  } catch { /* non-critical */ }
}
