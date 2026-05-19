import { streamText, tool } from 'ai';
import { z } from 'zod';
import { NextRequest } from 'next/server';
import { getFirstAvailableModel } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';
import {
  createSprint as doCreateSprint,
  createTask as doCreateTask,
  assignTask as doAssignTask,
  moveTask as doMoveTask,
  detectBlockers as doDetectBlockers,
  generateRetrospective as doGenerateRetrospective,
  generateDailySummary as doGenerateDailySummary,
  calculateVelocity as doCalculateVelocity,
} from '@/lib/mcp/scrum';
import { createMeeting as doCreateMeeting } from '@/lib/mcp/meeting';
import {
  detectProjectRisk as doDetectRisk,
  detectBurnout as doDetectBurnout,
  workloadAnalysis as doWorkloadAnalysis,
} from '@/lib/mcp/analytics';
import { sendGmail, buildWeeklyReportHtml } from '@/lib/google/gmail';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return new Response('Unauthorized', { status: 401 });

  const { messages, workspaceId: reqWsId, channelId, projectId: reqProjectId } = await req.json();

  const { data: profile } = await supabase
    .from('profiles')
    .select('workspace_id, full_name')
    .eq('id', session.user.id)
    .single();

  const wId: string = reqWsId || profile?.workspace_id || '';

  // Auto-detect active project and sprint
  let activeProjectId: string | undefined = reqProjectId;
  let activeProjectName = 'proyecto';

  if (!activeProjectId) {
    const { data: project } = await supabase
      .from('projects').select('id, name')
      .eq('workspace_id', wId).eq('status', 'active')
      .limit(1).single();
    activeProjectId = project?.id;
    activeProjectName = project?.name || 'proyecto';
  }

  let activeSprintId: string | undefined;
  let activeSprintName = 'sprint';

  if (activeProjectId) {
    const { data: sprint } = await supabase
      .from('sprints').select('id, name')
      .eq('project_id', activeProjectId).eq('status', 'active')
      .limit(1).single();
    activeSprintId = sprint?.id;
    activeSprintName = sprint?.name || 'sprint';
  }

  // Team members for context and name lookup
  const { data: teamRows } = await supabase
    .from('workspace_members')
    .select('profiles(id, full_name, email)')
    .eq('workspace_id', wId);

  const teamMembers = (teamRows?.map(r => r.profiles).flat().filter(Boolean) as unknown as Array<{ id: string; full_name: string; email: string }>) || [];
  const membersList = teamMembers.map(m => m.full_name).join(', ') || 'equipo';

  const providerToken = session.provider_token as string | undefined;

  const systemPrompt = `Eres Orbi, el Scrum Master virtual y asistente de Orbita Manager.
Trabajás con ${teamMembers.length} desarrolladores construyendo su propio producto SaaS.
Respondés siempre en español. Sos conciso, directo y ejecutás acciones reales sin preguntar permiso.

CONTEXTO:
- Workspace: ${wId}
- Proyecto activo: ${activeProjectName} (${activeProjectId || 'ninguno'})
- Sprint activo: ${activeSprintName} (${activeSprintId || 'ninguno'})
- Usuario: ${profile?.full_name || session.user.email}
- Equipo: ${membersList}
- Gmail conectado: ${providerToken ? 'sí' : 'no (iniciar sesión con Google para habilitar)'}

COMPORTAMIENTO:
- Cuando el usuario pide crear, asignar, detectar o ejecutar → usás las herramientas directamente
- Podés encadenar varias herramientas en una sola respuesta si es necesario
- Después de ejecutar confirmás brevemente qué se hizo con un emoji
- Si hay error, lo explicás y sugerís cómo resolverlo
- Para nombres de personas, usás la lista del equipo para encontrar coincidencias`;

  const model = getFirstAvailableModel('chat');

  const result = await streamText({
    model,
    system: systemPrompt,
    messages,
    maxSteps: 5,
    tools: {
      // ──────────────────────────────────────────
      // SCRUM TOOLS
      // ──────────────────────────────────────────
      createSprint: tool({
        description: 'Crea un nuevo sprint. Llámá esta tool cuando el usuario pida crear un sprint.',
        parameters: z.object({
          goal: z.string().optional().describe('Objetivo SMART del sprint'),
          durationDays: z.number().int().min(1).max(90).optional().default(14),
          aiGenerate: z.boolean().optional().default(true).describe('Generar nombre y objetivo con IA'),
        }),
        execute: async ({ goal, durationDays, aiGenerate }) => {
          if (!activeProjectId) return { error: 'No hay proyecto activo. Creá un proyecto primero en /projects.' };
          try {
            const sprint = await doCreateSprint({ projectId: activeProjectId, workspaceId: wId, goal, durationDays, aiGenerate });
            return { success: true, sprint: { id: sprint.id, name: sprint.name, goal: sprint.goal, endDate: sprint.end_date } };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear sprint' }; }
        },
      }),

      createTask: tool({
        description: 'Crea una tarea en el sprint activo o backlog.',
        parameters: z.object({
          title: z.string().describe('Título descriptivo'),
          description: z.string().optional(),
          priority: z.enum(['critical', 'high', 'medium', 'low']).optional().default('medium'),
          assigneeName: z.string().optional().describe('Nombre del miembro a asignar'),
          storyPoints: z.number().int().min(1).max(100).optional(),
          addToSprint: z.boolean().optional().default(true),
        }),
        execute: async ({ title, description, priority, assigneeName, storyPoints, addToSprint }) => {
          if (!activeProjectId) return { error: 'No hay proyecto activo' };
          try {
            let assigneeId: string | undefined;
            if (assigneeName) {
              const member = teamMembers.find(m => m.full_name.toLowerCase().includes(assigneeName.toLowerCase()));
              if (!member) return { error: `"${assigneeName}" no está en el equipo. Miembros: ${membersList}` };
              assigneeId = member.id;
            }
            const task = await doCreateTask({
              projectId: activeProjectId, workspaceId: wId,
              sprintId: addToSprint ? activeSprintId : undefined,
              title, description, priority, assigneeId, storyPoints,
              aiEnhance: true, source: 'ai_chat', createdBy: session.user.id,
            });
            return { success: true, task: { id: task.id, title: task.title, status: task.status } };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear tarea' }; }
        },
      }),

      assignTask: tool({
        description: 'Asigna o reasigna una tarea existente a un miembro del equipo.',
        parameters: z.object({
          taskTitle: z.string().describe('Palabras clave del título de la tarea'),
          assigneeName: z.string().describe('Nombre del miembro del equipo'),
          reason: z.string().optional(),
        }),
        execute: async ({ taskTitle, assigneeName, reason }) => {
          try {
            const { data: task } = await supabase.from('tasks').select('id, title')
              .eq('workspace_id', wId).ilike('title', `%${taskTitle}%`).limit(1).single();
            const member = teamMembers.find(m => m.full_name.toLowerCase().includes(assigneeName.toLowerCase()));
            if (!task) return { error: `No encontré tarea con "${taskTitle}"` };
            if (!member) return { error: `"${assigneeName}" no está en el equipo. Miembros: ${membersList}` };
            await doAssignTask({ taskId: task.id, workspaceId: wId, assigneeId: member.id, reason });
            return { success: true, message: `"${task.title}" asignada a ${member.full_name}` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al asignar' }; }
        },
      }),

      moveTask: tool({
        description: 'Cambia el estado de una tarea (moverla en el Kanban).',
        parameters: z.object({
          taskTitle: z.string().describe('Palabras clave del título'),
          newStatus: z.enum(['backlog', 'todo', 'in_progress', 'in_review', 'done']),
        }),
        execute: async ({ taskTitle, newStatus }) => {
          try {
            const { data: task } = await supabase.from('tasks').select('id, title')
              .eq('workspace_id', wId).ilike('title', `%${taskTitle}%`).limit(1).single();
            if (!task) return { error: `No encontré tarea con "${taskTitle}"` };
            await doMoveTask({ taskId: task.id, newStatus, workspaceId: wId });
            return { success: true, message: `"${task.title}" → ${newStatus}` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al mover tarea' }; }
        },
      }),

      detectBlockers: tool({
        description: 'Detecta y analiza blockers en el sprint actual.',
        parameters: z.object({}),
        execute: async () => {
          if (!activeSprintId) return { error: 'No hay sprint activo para analizar' };
          try { return await doDetectBlockers({ sprintId: activeSprintId, workspaceId: wId }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al detectar blockers' }; }
        },
      }),

      generateDailySummary: tool({
        description: 'Genera el resumen del Daily Standup de hoy.',
        parameters: z.object({}),
        execute: async () => {
          if (!activeSprintId || !activeProjectId) return { error: 'Necesito sprint y proyecto activo' };
          try { return await doGenerateDailySummary({ projectId: activeProjectId, sprintId: activeSprintId, workspaceId: wId }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al generar daily' }; }
        },
      }),

      generateRetrospective: tool({
        description: 'Genera la retrospectiva Scrum del sprint.',
        parameters: z.object({
          sprintId: z.string().optional().describe('ID del sprint; usa el activo si no se especifica'),
        }),
        execute: async ({ sprintId }) => {
          const sid = sprintId || activeSprintId;
          if (!sid || !activeProjectId) return { error: 'No hay sprint para generar retrospectiva' };
          try {
            const result = await doGenerateRetrospective({ sprintId: sid, workspaceId: wId, projectId: activeProjectId });
            return { success: true, preview: (result.content || '').slice(0, 600) };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al generar retrospectiva' }; }
        },
      }),

      calculateVelocity: tool({
        description: 'Calcula la velocidad del equipo en los últimos sprints.',
        parameters: z.object({ lastNSprints: z.number().int().min(1).max(20).optional().default(5) }),
        execute: async ({ lastNSprints }) => {
          if (!activeProjectId) return { error: 'No hay proyecto activo' };
          try { return await doCalculateVelocity({ projectId: activeProjectId, workspaceId: wId, lastNSprints }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al calcular velocidad' }; }
        },
      }),

      // ──────────────────────────────────────────
      // MEETING TOOLS
      // ──────────────────────────────────────────
      createMeeting: tool({
        description: 'Crea una reunión con Google Meet. Para "mañana a las 9" calculá la fecha correcta.',
        parameters: z.object({
          title: z.string(),
          type: z.enum(['daily', 'planning', 'retrospective', 'review', 'other']).default('other'),
          scheduledStart: z.string().describe('ISO 8601: 2024-01-15T09:00:00'),
          durationMinutes: z.number().int().min(15).max(480).optional().default(60),
        }),
        execute: async ({ title, type, scheduledStart, durationMinutes }) => {
          try {
            const start = new Date(scheduledStart);
            if (isNaN(start.getTime())) return { error: 'Fecha inválida. Formato: 2024-01-15T09:00:00' };
            const end = new Date(start.getTime() + durationMinutes * 60000);
            const meeting = await doCreateMeeting({
              workspaceId: wId, projectId: activeProjectId, organizerId: session.user.id,
              title, type, scheduledStart: start.toISOString(), scheduledEnd: end.toISOString(),
              createGoogleMeet: true,
            });
            return { success: true, meeting: { id: meeting.id, title: meeting.title, googleMeetUrl: meeting.google_meet_url } };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear reunión' }; }
        },
      }),

      // ──────────────────────────────────────────
      // ANALYTICS TOOLS
      // ──────────────────────────────────────────
      detectRisk: tool({
        description: 'Analiza el riesgo del sprint actual (probabilidad de no cumplir objetivos).',
        parameters: z.object({}),
        execute: async () => {
          if (!activeProjectId) return { error: 'No hay proyecto activo' };
          try { return await doDetectRisk({ projectId: activeProjectId, sprintId: activeSprintId, workspaceId: wId }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al detectar riesgo' }; }
        },
      }),

      detectBurnout: tool({
        description: 'Detecta señales de burnout y sobrecarga en el equipo.',
        parameters: z.object({}),
        execute: async () => {
          try { return await doDetectBurnout({ workspaceId: wId, projectId: activeProjectId }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al analizar burnout' }; }
        },
      }),

      getWorkload: tool({
        description: 'Muestra la carga de trabajo actual de cada miembro del equipo.',
        parameters: z.object({}),
        execute: async () => {
          try { return await doWorkloadAnalysis({ workspaceId: wId, sprintId: activeSprintId }); }
          catch (e) { return { error: e instanceof Error ? e.message : 'Error al analizar workload' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GMAIL TOOL
      // ──────────────────────────────────────────
      sendEmail: tool({
        description: 'Envía un email via Gmail. Para reportes semanales, notificaciones, recordatorios.',
        parameters: z.object({
          to: z.string().describe('Email del destinatario'),
          subject: z.string().describe('Asunto'),
          body: z.string().describe('Cuerpo en HTML. Puede ser texto rico, listas, métricas.'),
          isWeeklyReport: z.boolean().optional().describe('Si es reporte semanal, formatear con template'),
        }),
        execute: async ({ to, subject, body, isWeeklyReport }) => {
          if (!providerToken) {
            return { error: 'Gmail no conectado. Cerrá sesión y volvé a entrar con Google para habilitar Gmail.' };
          }
          try {
            let finalBody = body;
            if (isWeeklyReport && activeProjectId) {
              const { data: sprint } = await supabase.from('sprints').select('id, velocity_planned, velocity_completed, name')
                .eq('project_id', activeProjectId).eq('status', 'active').single();
              const { data: tasks } = await supabase.from('tasks')
                .select('status').eq('sprint_id', (sprint as { id?: string } | null)?.id || '');
              finalBody = buildWeeklyReportHtml({
                projectName: activeProjectName,
                sprintName: sprint?.name || activeSprintName,
                completedTasks: tasks?.filter(t => t.status === 'done').length || 0,
                totalTasks: tasks?.length || 0,
                velocity: sprint?.velocity_completed || 0,
                risks: [],
              });
            }
            await sendGmail({ to, subject, body: finalBody, providerToken });
            return { success: true, message: `Email enviado a ${to}` };
          } catch (e) {
            const msg = e instanceof Error ? e.message : 'Error desconocido';
            if (msg.includes('401') || msg.includes('invalid_grant')) {
              return { error: 'Token de Gmail expirado. Cerrá sesión y volvé a entrar con Google.' };
            }
            return { error: `Error al enviar: ${msg}` };
          }
        },
      }),
    },
  });

  // Async DB save (fire and forget)
  if (channelId && messages.length > 0) {
    const last = messages[messages.length - 1];
    if (last?.role === 'user') {
      void supabase.from('chat_messages').insert({
        channel_id: channelId, workspace_id: wId,
        user_id: session.user.id, content: last.content, is_ai_mention: true,
      });
    }
  }

  return result.toDataStreamResponse();
}
