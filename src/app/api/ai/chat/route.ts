import { NextRequest, NextResponse } from 'next/server';
import { routeAIStream } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';
import { CoreMessage } from 'ai';

const ORBITA_SYSTEM = `Eres Orbi, el asistente IA de Orbita Manager — una plataforma de gestión de equipos y proyectos.
Eres un Scrum Master virtual, coordinador de proyectos y analista empresarial.
Respondes siempre en español de manera concisa, clara y accionable.
Tienes acceso al contexto del workspace: proyectos, sprints, tareas, reuniones y métricas del equipo.
Cuando el usuario pide crear, asignar, mover o generar algo, confirma la acción y detalla qué se hizo.
Emoji ocasionales para hacer la comunicación más amigable.`;

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { messages, workspaceId, channelId } = await req.json();

    if (!messages?.length) {
      return NextResponse.json({ error: 'No messages provided' }, { status: 400 });
    }

    const coreMessages: CoreMessage[] = messages.map((m: { role: string; content: string }) => ({
      role: m.role as 'user' | 'assistant',
      content: m.content,
    }));

    const { stream, modelKey } = await routeAIStream({
      taskType: 'chat',
      messages: coreMessages,
      system: ORBITA_SYSTEM,
      maxTokens: 1024,
      temperature: 0.7,
    });

    // Save message to DB if channelId provided
    if (channelId) {
      const lastUserMessage = messages[messages.length - 1];
      if (lastUserMessage?.role === 'user') {
        await supabase.from('chat_messages').insert({
          channel_id: channelId,
          workspace_id: workspaceId,
          user_id: session.user.id,
          content: lastUserMessage.content,
          is_ai_mention: lastUserMessage.content.toLowerCase().includes('@ia') || lastUserMessage.content.toLowerCase().includes('@orbi'),
        });
      }
    }

    // Stream response
    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        let fullText = '';
        try {
          for await (const chunk of stream) {
            fullText += chunk;
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: chunk })}\n\n`));
          }

          // Save AI response to DB
          if (channelId && fullText) {
            const model = modelKey.split(':');
            await supabase.from('chat_messages').insert({
              channel_id: channelId,
              workspace_id: workspaceId,
              content: fullText,
              is_ai_response: true,
              ai_provider: model[0],
              ai_model: model[1],
            });
          }

          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ done: true, modelUsed: modelKey })}\n\n`));
        } catch (e) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ error: 'Stream error' })}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      },
    });

  } catch (error) {
    console.error('AI Chat error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
