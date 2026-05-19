import { NextRequest, NextResponse } from 'next/server';
import { routeAI } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';
import {
  createSprint, createTask, assignTask, moveTask,
  calculateVelocity, generateRetrospective, generateDailySummary, detectBlockers
} from '@/lib/mcp/scrum';
import { createMeeting, processMeetingTranscript, summarizeMeeting } from '@/lib/mcp/meeting';
import { detectProjectRisk, detectBurnout, generateExecutiveInsights } from '@/lib/mcp/analytics';

// ============================================================
// AI COMMAND PARSER & EXECUTOR
// Natural language → MCP action
// ============================================================

const COMMAND_PARSER_SYSTEM = `Eres un parser de comandos de gestión de proyectos.
Tu única tarea es analizar el comando del usuario e identificar la acción a ejecutar.
Responde SOLO con JSON válido, sin explicaciones.

Acciones disponibles:
- create_sprint: {action, params: {goal?, durationDays?, aiGenerate}}
- create_task: {action, params: {title, priority?, assigneeName?, aiEnhance}}
- assign_task: {action, params: {taskTitle, assigneeName}}
- move_task: {action, params: {taskTitle, newStatus}}
- detect_blockers: {action, params: {}}
- calculate_velocity: {action, params: {}}
- generate_retrospective: {action, params: {}}
- generate_daily: {action, params: {}}
- create_meeting: {action, params: {title, type, time?, date?}}
- summarize_meeting: {action, params: {text?}}
- detect_risk: {action, params: {}}
- detect_burnout: {action, params: {}}
- executive_insights: {action, params: {}}
- general_chat: {action, params: {response: "respuesta directa"}}`;

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { command, workspaceId, projectId, sprintId } = await req.json();

    // Step 1: Parse command with AI
    const parseResult = await routeAI({
      taskType: 'scrum',
      messages: [{ role: 'user', content: command }],
      system: COMMAND_PARSER_SYSTEM,
      maxTokens: 512,
      temperature: 0.1,
      workspaceId,
    });

    let parsed: { action: string; params: Record<string, unknown> };
    try {
      parsed = JSON.parse(parseResult.text.replace(/```json\n?|\n?```/g, '').trim());
    } catch {
      // If parsing fails, treat as general chat
      parsed = { action: 'general_chat', params: { response: '' } };
    }

    const { action, params } = parsed;
    let response = '';
    let data: unknown = null;

    // Step 2: Execute action via MCP
    switch (action) {
      case 'create_sprint': {
        if (!projectId) { response = 'Necesito un proyecto activo para crear el sprint. ¿En qué proyecto trabajamos?'; break; }
        const sprint = await createSprint({
          projectId,
          workspaceId,
          goal: params.goal as string,
          durationDays: params.durationDays as number || 14,
          aiGenerate: params.aiGenerate as boolean ?? true,
        });
        response = `✅ **Sprint creado**: ${sprint.name}\n📎 Goal: ${sprint.goal || 'Sin objetivo definido'}\n📅 ${sprint.start_date} → ${sprint.end_date}`;
        data = sprint;
        break;
      }

      case 'create_task': {
        if (!projectId) { response = 'Necesito un proyecto para crear la tarea.'; break; }
        const task = await createTask({
          projectId,
          workspaceId,
          sprintId,
          title: params.title as string || command.replace(/crea? tarea?/i, '').trim(),
          priority: params.priority as string || 'medium',
          aiEnhance: params.aiEnhance as boolean ?? true,
          createdBy: session.user.id,
          source: 'ai',
        });
        response = `✅ **Tarea creada**: ${task.title}\n🎯 Prioridad: ${task.priority}\n📍 Estado: ${task.status}${task.story_points ? `\n⭐ Story points: ${task.story_points}` : ''}`;
        data = task;
        break;
      }

      case 'detect_blockers': {
        if (!sprintId) { response = 'No hay sprint activo para detectar blockers.'; break; }
        const blockers = await detectBlockers({ sprintId, workspaceId });
        if (blockers.blockers.length === 0) {
          response = '🟢 **Sin blockers detectados** — El sprint está en buen estado.';
        } else {
          response = `🔴 **${blockers.blockers.length} blocker(s) detectado(s)** (Riesgo: ${blockers.risk})\n\n` +
            blockers.blockers.map((b: { task: string; severity: string; recommendation: string }) =>
              `• **${b.task}** [${b.severity}]\n  → ${b.recommendation}`
            ).join('\n\n');
        }
        data = blockers;
        break;
      }

      case 'generate_daily': {
        if (!projectId || !sprintId) { response = 'Necesito un sprint activo para el daily.'; break; }
        const daily = await generateDailySummary({ projectId, sprintId, workspaceId });
        response = daily.summary;
        data = daily.metrics;
        break;
      }

      case 'generate_retrospective': {
        if (!projectId || !sprintId) { response = 'Necesito un sprint para generar la retrospectiva.'; break; }
        const retro = await generateRetrospective({ sprintId, workspaceId, projectId });
        response = retro.content;
        data = retro.report;
        break;
      }

      case 'calculate_velocity': {
        if (!projectId) { response = 'Necesito un proyecto para calcular la velocidad.'; break; }
        const vel = await calculateVelocity({ projectId, workspaceId });
        response = `📊 **Velocidad del equipo**\n⚡ Promedio: **${vel.velocity} puntos/sprint**\n📈 Tendencia: ${vel.trend === 'improving' ? '↑ Mejorando' : vel.trend === 'declining' ? '↓ Declining' : '→ Estable'}\n💡 ${vel.recommendation}`;
        data = vel;
        break;
      }

      case 'detect_risk': {
        if (!projectId) { response = 'Necesito un proyecto para analizar el riesgo.'; break; }
        const risk = await detectProjectRisk({ projectId, sprintId, workspaceId });
        const emoji = risk.riskLevel === 'low' ? '🟢' : risk.riskLevel === 'medium' ? '🟡' : risk.riskLevel === 'high' ? '🟠' : '🔴';
        response = `${emoji} **Riesgo del sprint: ${risk.riskLevel.toUpperCase()}** (${Math.round(risk.riskScore * 100)}%)\n\n${risk.aiInsights}`;
        data = risk;
        break;
      }

      case 'detect_burnout': {
        const burnout = await detectBurnout({ workspaceId });
        const emoji = burnout.teamBurnoutRisk === 'low' ? '🟢' : burnout.teamBurnoutRisk === 'medium' ? '🟡' : '🔴';
        response = `${emoji} **Burnout del equipo: ${burnout.teamBurnoutRisk.toUpperCase()}**\n\n`;
        const highRisk = burnout.members.filter(m => m.risk === 'high');
        if (highRisk.length) response += `⚠️ En riesgo alto: ${highRisk.map(m => m.name).join(', ')}\n\n`;
        response += burnout.recommendations.slice(0, 3).join('\n');
        data = burnout;
        break;
      }

      case 'executive_insights': {
        const insights = await generateExecutiveInsights({ workspaceId });
        response = insights;
        break;
      }

      case 'create_meeting': {
        const now = new Date();
        const startTime = new Date(now);
        startTime.setDate(startTime.getDate() + 1);
        startTime.setHours(9, 0, 0, 0);
        const endTime = new Date(startTime);
        endTime.setMinutes(endTime.getMinutes() + 60);

        const meeting = await createMeeting({
          workspaceId,
          projectId,
          organizerId: session.user.id,
          title: params.title as string || 'Reunión del equipo',
          type: (params.type as string) || 'general',
          scheduledStart: startTime.toISOString(),
          scheduledEnd: endTime.toISOString(),
          createGoogleMeet: true,
        });
        response = `📅 **Reunión creada**: ${meeting.title}\n🕐 ${new Date(meeting.scheduled_start).toLocaleString('es')}\n${meeting.google_meet_url ? `🎥 Google Meet: ${meeting.google_meet_url}` : ''}`;
        data = meeting;
        break;
      }

      case 'general_chat':
      default: {
        // Fall through to general AI response
        const chatResult = await routeAI({
          taskType: 'chat',
          messages: [{ role: 'user', content: command }],
          system: `Eres Orbi, el asistente IA de Orbita Manager. Respondes en español.
Eres un Scrum Master virtual y coordinador de proyectos experto.
Sé conciso y accionable. Usa emojis con moderación.`,
          maxTokens: 1024,
          workspaceId,
        });
        response = chatResult.text || 'No pude procesar el comando.';
      }
    }

    return NextResponse.json({
      response,
      action,
      data,
      modelUsed: parseResult.modelUsed,
      providerUsed: parseResult.providerUsed,
    });

  } catch (error) {
    console.error('Command error:', error);
    return NextResponse.json({ error: 'Error procesando el comando' }, { status: 500 });
  }
}
