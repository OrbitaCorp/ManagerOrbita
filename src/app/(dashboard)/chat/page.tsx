import { Metadata } from 'next';
import { AIChatInterface } from '@/components/ai/chat-interface';
import { createServerSupabase } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'AI Chat' };

export default async function ChatPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: workspaceMember } = await supabase
    .from('workspace_members')
    .select('workspace_id, workspaces(id, name)')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .limit(1)
    .single();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const workspace = (workspaceMember?.workspaces as any) as { id: string; name: string } | null;

  // Get or create AI channel
  let channel = null;
  if (workspace) {
    const { data: existing } = await supabase
      .from('chat_channels')
      .select('*')
      .eq('workspace_id', workspace.id)
      .eq('type', 'ai')
      .limit(1)
      .single();

    if (existing) {
      channel = existing;
    } else {
      const { data: newChannel } = await supabase
        .from('chat_channels')
        .insert({
          workspace_id: workspace.id,
          name: 'AI Assistant',
          type: 'ai',
          is_ai_channel: true,
          created_by: user.id,
        })
        .select()
        .single();
      channel = newChannel;
    }
  }

  // Cleanup messages older than 15 days (non-blocking)
  if (channel) {
    const cutoff = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString();
    supabase
      .from('chat_messages')
      .delete()
      .eq('channel_id', channel.id)
      .lt('created_at', cutoff)
      .then(() => {});
  }

  const { data: messages } = channel ? await supabase
    .from('chat_messages')
    .select('id, content, is_ai_response, created_at')
    .eq('channel_id', channel.id)
    .order('created_at', { ascending: true })
    .limit(60) : { data: [] };

  return (
    <AIChatInterface
      workspaceId={workspace?.id || ''}
      channelId={channel?.id || ''}
      userId={user.id}
      initialMessages={messages || []}
    />
  );
}
