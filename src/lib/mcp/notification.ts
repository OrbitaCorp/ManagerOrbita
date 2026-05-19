// ============================================================
// NOTIFICATION MCP - Smart notification system
// ============================================================

import { quickGenerate } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';

export async function sendNotification(params: {
  workspaceId: string;
  userIds: string[];
  type: string;
  title: string;
  body?: string;
  actionUrl?: string;
  relatedEntityId?: string;
  relatedEntityType?: string;
  isAiGenerated?: boolean;
}) {
  const supabase = await createServerSupabase();

  const notifications = params.userIds.map(userId => ({
    workspace_id: params.workspaceId,
    user_id: userId,
    type: params.type,
    title: params.title,
    body: params.body,
    action_url: params.actionUrl,
    related_entity_id: params.relatedEntityId,
    related_entity_type: params.relatedEntityType,
    is_ai_generated: params.isAiGenerated || false,
  }));

  const { error } = await supabase.from('notifications').insert(notifications);
  if (error) console.error('Notification error:', error);
  return { sent: notifications.length };
}

export async function sendDeadlineWarnings(params: { workspaceId: string }) {
  const supabase = await createServerSupabase();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(23, 59, 59);

  const { data: dueTasks } = await supabase
    .from('tasks')
    .select('id, title, assignee_id, due_date, priority')
    .eq('workspace_id', params.workspaceId)
    .lte('due_date', tomorrow.toISOString())
    .not('status', 'in', '["done","cancelled"]')
    .not('assignee_id', 'is', null);

  for (const task of dueTasks || []) {
    await sendNotification({
      workspaceId: params.workspaceId,
      userIds: [task.assignee_id],
      type: 'deadline_warning',
      title: `⚠️ Tarea vence pronto: ${task.title}`,
      body: `La tarea vence el ${new Date(task.due_date).toLocaleDateString('es')}`,
      actionUrl: `/tasks/${task.id}`,
      relatedEntityId: task.id,
      relatedEntityType: 'task',
      isAiGenerated: true,
    });
  }

  return { warned: dueTasks?.length || 0 };
}

export async function generateAIInsightNotification(params: {
  workspaceId: string;
  userId: string;
  context: string;
}) {
  const insight = await quickGenerate(
    'notification',
    `Genera una notificación de insight AI concisa (máx 100 chars título, 200 chars cuerpo):
Contexto: ${params.context}

Responde JSON: {"title": "...", "body": "..."}`,
    'Eres un asistente conciso. Generas notificaciones útiles y accionables.',
    params.workspaceId
  );

  try {
    const { title, body } = JSON.parse(insight.replace(/```json\n?|\n?```/g, '').trim());
    return sendNotification({
      workspaceId: params.workspaceId,
      userIds: [params.userId],
      type: 'ai_insight',
      title,
      body,
      isAiGenerated: true,
    });
  } catch {
    return { sent: 0 };
  }
}
