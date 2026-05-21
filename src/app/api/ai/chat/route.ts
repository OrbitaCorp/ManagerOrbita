import { tool } from 'ai';
import { z } from 'zod';
import { NextRequest } from 'next/server';
import { streamTextWithFallback } from '@/lib/ai/router';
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
import { createMeeting as doCreateMeeting, cancelMeeting as doCancelMeeting, rescheduleMeeting as doRescheduleMeeting } from '@/lib/mcp/meeting';
import {
  detectProjectRisk as doDetectRisk,
  detectBurnout as doDetectBurnout,
  workloadAnalysis as doWorkloadAnalysis,
} from '@/lib/mcp/analytics';
import { sendGmail, buildWeeklyReportHtml } from '@/lib/google/gmail';
import { saveTextToDrive } from '@/lib/google/drive';
import { createRetrospectiveDoc, createWeeklyReportDoc } from '@/lib/google/docs';
import { createSprintMetricsSheet, exportTasksToSheet } from '@/lib/google/sheets';
import { createSprintReviewPresentation } from '@/lib/google/slides';
import { searchContacts } from '@/lib/google/people';
import { getProjectContext, getWorkspaceOverview, ORBITA_CONTEXT } from '@/lib/mcp/knowledge';
import { createNotification, createTeamNotification } from '@/lib/notifications';

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response('Unauthorized', { status: 401 });

  // provider_token only available from session cookie (used for Google APIs)
  const { data: { session } } = await supabase.auth.getSession();

  const { messages, workspaceId: reqWsId, channelId, projectId: reqProjectId } = await req.json();

  const { data: profile } = await supabase
    .from('profiles')
    .select('workspace_id, full_name')
    .eq('id', user.id)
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

  const providerToken = session?.provider_token as string | undefined;

  // Build the three-layer AI context — keep concise to save tokens
  let workspaceOverview = '';
  let projectContext = '';

  try {
    workspaceOverview = await getWorkspaceOverview(wId);
    // Trim to ~800 chars to avoid blowing token limits
    if (workspaceOverview.length > 800) workspaceOverview = workspaceOverview.slice(0, 800) + '…';
  } catch { /* continue */ }

  try {
    if (activeProjectId) {
      projectContext = await getProjectContext(activeProjectId, wId);
      if (projectContext.length > 1200) projectContext = projectContext.slice(0, 1200) + '…';
    }
  } catch { /* continue if knowledge table not yet created */ }

  const systemPrompt = `Sos Orbi, Scrum Master virtual de Orbita Corp. Respondés en español, sos conciso y ejecutás acciones reales.

EMPRESA: ${ORBITA_CONTEXT}
EQUIPO: ${membersList} (${teamMembers.length} personas)
PROYECTOS: ${workspaceOverview || 'Sin proyectos.'}
SESIÓN: proyecto=${activeProjectName} (${activeProjectId || 'ninguno'}) | sprint=${activeSprintName} (${activeSprintId || 'ninguno'}) | usuario=${profile?.full_name || user.email} | Google=${providerToken ? 'conectado' : 'no'}
${projectContext ? `CONOCIMIENTO: ${projectContext}` : ''}
REGLAS: ejecutá tools directamente, encadená si hace falta, confirmá con emoji, para nombres buscá en la lista del equipo.
EXCEPCIONES (pedí el dato faltante ANTES de ejecutar): reuniones sin título concreto → preguntá el título; sprint sin nombre/objetivo → preguntá; tarea sin descripción clara → preguntá. Nunca inventes datos.`;

  const result = await streamTextWithFallback('chat', {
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
            void createNotification({ workspaceId: wId, userId: user.id, title: `Sprint creado: ${sprint.name}`, body: sprint.goal || undefined, type: 'sprint_created', link: `/projects/${activeProjectId}` });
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
              aiEnhance: true, source: 'ai_chat', createdBy: user.id,
            });
            void createNotification({ workspaceId: wId, userId: user.id, title: `Tarea creada: ${task.title}`, body: priority ? `Prioridad: ${priority}` : undefined, type: 'task_created', link: `/projects/${activeProjectId}` });
            if (assigneeId && assigneeId !== user.id) {
              void createNotification({ workspaceId: wId, userId: assigneeId, title: `Tarea asignada: ${task.title}`, body: `Por ${profile?.full_name || 'Orbi'}`, type: 'task_assigned', link: `/projects/${activeProjectId}` });
            }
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
          try {
            const result = await doDetectBlockers({ sprintId: activeSprintId, workspaceId: wId });
            const count = (result as { blockers?: unknown[] }).blockers?.length ?? 0;
            if (count > 0) void createNotification({ workspaceId: wId, userId: user.id, title: `${count} blocker${count > 1 ? 's' : ''} detectado${count > 1 ? 's' : ''}`, body: `En sprint: ${activeSprintName}`, type: 'blocker_detected', link: `/projects/${activeProjectId}` });
            return result;
          }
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
        description: 'Crea una reunión. IMPORTANTE: si el usuario no proporcionó un título concreto (no es "reunión", "meet" o similar genérico), preguntá el título ANTES de llamar esta tool. No inventes ni uses títulos genéricos. Para calcular fechas relativas ("mañana", "el 22") usá la fecha actual del sistema.',
        parameters: z.object({
          title: z.string().describe('Título específico de la reunión (NO genérico)'),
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
              workspaceId: wId, projectId: activeProjectId, organizerId: user.id,
              title, type, scheduledStart: start.toISOString(), scheduledEnd: end.toISOString(),
              createGoogleMeet: true,
            });
            void createTeamNotification({ workspaceId: wId, userIds: teamMembers.map(m => m.id), title: `Reunión creada: ${meeting.title}`, body: `${new Date(start).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })} a las ${new Date(start).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`, type: 'meeting_created', link: `/meetings/${meeting.id}` });
            return { success: true, meeting: { id: meeting.id, title: meeting.title, googleMeetUrl: meeting.google_meet_url } };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear reunión' }; }
        },
      }),

      cancelMeeting: tool({
        description: 'Cancela una reunión y su evento de Google Calendar. Notifica a los asistentes.',
        parameters: z.object({
          meetingTitle: z.string().describe('Palabras clave del título de la reunión'),
          sendNotifications: z.boolean().optional().default(true).describe('Enviar emails de cancelación a los asistentes'),
        }),
        execute: async ({ meetingTitle, sendNotifications }) => {
          try {
            const { data: meeting } = await supabase
              .from('meetings')
              .select('id, title, status')
              .eq('workspace_id', wId)
              .ilike('title', `%${meetingTitle}%`)
              .neq('status', 'cancelled')
              .order('scheduled_start', { ascending: true })
              .limit(1)
              .single();
            if (!meeting) return { error: `No encontré una reunión activa con "${meetingTitle}"` };
            const result = await doCancelMeeting({
              meetingId: meeting.id,
              workspaceId: wId,
              accessToken: providerToken,
              sendNotifications,
            });
            void createTeamNotification({ workspaceId: wId, userIds: teamMembers.map(m => m.id), title: `Reunión cancelada: ${result.title}`, type: 'meeting_cancelled' });
            return { success: true, message: `"${result.title}" cancelada${sendNotifications ? ' · asistentes notificados' : ''}` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al cancelar' }; }
        },
      }),

      rescheduleMeeting: tool({
        description: 'Pospone o reprograma una reunión a una nueva fecha/hora. Actualiza Google Calendar y notifica asistentes.',
        parameters: z.object({
          meetingTitle: z.string().describe('Palabras clave del título de la reunión'),
          newStart: z.string().describe('Nueva fecha y hora de inicio ISO 8601: 2024-01-15T09:00:00'),
          durationMinutes: z.number().int().min(15).max(480).optional().default(60),
          newTitle: z.string().optional().describe('Nuevo título si cambia'),
          notifyAttendees: z.boolean().optional().default(true),
        }),
        execute: async ({ meetingTitle, newStart, durationMinutes, newTitle, notifyAttendees }) => {
          try {
            const start = new Date(newStart);
            if (isNaN(start.getTime())) return { error: 'Fecha inválida. Formato: 2024-01-15T09:00:00' };
            const end = new Date(start.getTime() + durationMinutes * 60000);

            const { data: meeting } = await supabase
              .from('meetings')
              .select('id, title')
              .eq('workspace_id', wId)
              .ilike('title', `%${meetingTitle}%`)
              .neq('status', 'cancelled')
              .order('scheduled_start', { ascending: true })
              .limit(1)
              .single();
            if (!meeting) return { error: `No encontré una reunión activa con "${meetingTitle}"` };

            await doRescheduleMeeting({
              meetingId: meeting.id,
              workspaceId: wId,
              newStart: start.toISOString(),
              newEnd: end.toISOString(),
              newTitle,
              accessToken: providerToken,
              notifyAttendees,
            });

            const label = newTitle || meeting.title;
            return {
              success: true,
              message: `"${label}" reprogramada para ${start.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })} a las ${start.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}${notifyAttendees ? ' · asistentes notificados' : ''}`,
            };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al reprogramar' }; }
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
          try {
            const result = await doDetectRisk({ projectId: activeProjectId, sprintId: activeSprintId, workspaceId: wId });
            const level = (result as { riskLevel?: string }).riskLevel;
            if (level === 'high' || level === 'critical') void createNotification({ workspaceId: wId, userId: user.id, title: `Riesgo ${level?.toUpperCase()} en ${activeProjectName}`, body: `Sprint: ${activeSprintName}`, type: 'risk_detected', link: `/projects/${activeProjectId}` });
            return result;
          }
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
      // GOOGLE DRIVE TOOL
      // ──────────────────────────────────────────
      saveToDrive: tool({
        description: 'Guarda un documento, resumen o reporte en Google Drive del equipo.',
        parameters: z.object({
          fileName: z.string().describe('Nombre del archivo con extensión, e.g. "Retro Sprint 5.txt"'),
          content: z.string().describe('Contenido del archivo'),
          subfolder: z.enum(['Sprints', 'Reuniones', 'Reportes', 'Retrospectivas']).optional().describe('Carpeta destino'),
        }),
        execute: async ({ fileName, content, subfolder }) => {
          if (!providerToken) return { error: 'Google Drive no conectado. Iniciá sesión con Google.' };
          try {
            const { fileId, webViewLink } = await saveTextToDrive({
              accessToken: providerToken,
              fileName,
              content,
              workspaceName: activeProjectName,
              subfolder,
            });
            return { success: true, fileId, url: webViewLink, message: `Guardado en Drive: ${fileName}` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al guardar en Drive' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GOOGLE DOCS TOOL
      // ──────────────────────────────────────────
      createDoc: tool({
        description: 'Crea un Google Doc formateado. Útil para retrospectivas, reportes semanales y resúmenes de reuniones.',
        parameters: z.object({
          type: z.enum(['retrospectiva', 'reporte_semanal', 'general']).describe('Tipo de documento'),
          title: z.string().optional().describe('Título del documento (se auto-genera si no se especifica)'),
          content: z.string().describe('Contenido principal o resumen a incluir en el doc'),
          highlights: z.array(z.string()).optional().describe('Puntos positivos o logros'),
          improvements: z.array(z.string()).optional().describe('Puntos a mejorar o riesgos'),
          actionItems: z.array(z.string()).optional().describe('Action items o próximos pasos'),
        }),
        execute: async ({ type, title, content, highlights, improvements, actionItems }) => {
          if (!providerToken) return { error: 'Google Docs no conectado. Iniciá sesión con Google.' };
          try {
            let result: { docId: string; docUrl: string };

            if (type === 'retrospectiva') {
              result = await createRetrospectiveDoc({
                accessToken: providerToken,
                projectName: activeProjectName,
                sprintName: activeSprintName,
                content,
                wellDone: highlights || [],
                toImprove: improvements || [],
                actionItems: actionItems || [],
              });
            } else if (type === 'reporte_semanal') {
              const { data: sprint } = await supabase.from('sprints').select('velocity_planned, velocity_completed, name')
                .eq('project_id', activeProjectId || '').eq('status', 'active').single();
              const { data: tasks } = await supabase.from('tasks').select('status').eq('sprint_id', activeSprintId || '');
              result = await createWeeklyReportDoc({
                accessToken: providerToken,
                projectName: activeProjectName,
                sprintName: sprint?.name || activeSprintName,
                completedTasks: tasks?.filter(t => t.status === 'done').length || 0,
                totalTasks: tasks?.length || 0,
                velocity: sprint?.velocity_completed || 0,
                highlights: highlights || [],
                risks: improvements || [],
                nextWeekGoals: actionItems || [],
              });
            } else {
              const { createGoogleDoc } = await import('@/lib/google/docs');
              result = await createGoogleDoc({
                accessToken: providerToken,
                title: title || `Documento — ${activeProjectName} — ${new Date().toLocaleDateString('es-AR')}`,
                sections: [{ heading: title || 'Documento', body: content }],
              });
            }

            return { success: true, ...result, message: `Google Doc creado correctamente` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear Google Doc' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GOOGLE SHEETS TOOL
      // ──────────────────────────────────────────
      createSheet: tool({
        description: 'Crea una hoja de cálculo en Google Sheets con métricas del sprint o exporta tareas.',
        parameters: z.object({
          type: z.enum(['metricas_sprint', 'exportar_tareas']).describe('Tipo de planilla'),
        }),
        execute: async ({ type }) => {
          if (!providerToken) return { error: 'Google Sheets no conectado. Iniciá sesión con Google.' };
          if (!activeProjectId) return { error: 'No hay proyecto activo' };
          try {
            if (type === 'metricas_sprint') {
              const { data: sprintsRaw } = await supabase
                .from('sprints')
                .select('name, start_date, end_date, velocity_planned, velocity_completed')
                .eq('project_id', activeProjectId)
                .order('sprint_number', { ascending: false })
                .limit(10);

              const sprintMetrics = (sprintsRaw || []).map(s => ({
                sprintName: s.name,
                startDate: s.start_date || '',
                endDate: s.end_date || '',
                plannedPoints: s.velocity_planned || 0,
                completedPoints: s.velocity_completed || 0,
                completedTasks: 0,
                totalTasks: 0,
                teamSize: teamMembers.length,
              }));

              const result = await createSprintMetricsSheet({
                accessToken: providerToken,
                projectName: activeProjectName,
                sprints: sprintMetrics,
              });
              return { success: true, ...result, message: `Planilla de métricas creada` };

            } else {
              const { data: tasksRaw } = await supabase
                .from('tasks')
                .select('title, status, priority, assignee_id, story_points, due_date, created_at')
                .eq('sprint_id', activeSprintId || '')
                .order('created_at', { ascending: false });

              const taskRows = (tasksRaw || []).map(t => ({
                title: t.title,
                status: t.status,
                priority: t.priority,
                assignee: teamMembers.find(m => m.id === t.assignee_id)?.full_name || 'Sin asignar',
                storyPoints: t.story_points || 0,
                dueDate: t.due_date || undefined,
                createdAt: new Date(t.created_at).toLocaleDateString('es-AR'),
              }));

              const result = await exportTasksToSheet({
                accessToken: providerToken,
                projectName: activeProjectName,
                sprintName: activeSprintName,
                tasks: taskRows,
              });
              return { success: true, ...result, message: `Tareas exportadas a Google Sheets` };
            }
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear planilla' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GOOGLE SLIDES TOOL
      // ──────────────────────────────────────────
      createPresentation: tool({
        description: 'Crea la presentación del Sprint Review en Google Slides automáticamente.',
        parameters: z.object({
          nextSprintGoal: z.string().optional().describe('Objetivo del próximo sprint para la última slide'),
          highlights: z.array(z.string()).optional().describe('Logros del sprint para incluir'),
        }),
        execute: async ({ nextSprintGoal, highlights }) => {
          if (!providerToken) return { error: 'Google Slides no conectado. Iniciá sesión con Google.' };
          if (!activeProjectId) return { error: 'No hay proyecto activo' };
          try {
            const { data: sprint } = await supabase.from('sprints')
              .select('goal, velocity_planned, velocity_completed, name')
              .eq('project_id', activeProjectId).eq('status', 'active').single();
            const { data: tasks } = await supabase.from('tasks').select('status').eq('sprint_id', activeSprintId || '');

            const result = await createSprintReviewPresentation({
              accessToken: providerToken,
              projectName: activeProjectName,
              sprintName: sprint?.name || activeSprintName,
              sprintGoal: (sprint?.goal as string | null) || 'Sin objetivo definido',
              completedTasks: tasks?.filter(t => t.status === 'done').length || 0,
              totalTasks: tasks?.length || 0,
              velocity: sprint?.velocity_completed || 0,
              plannedVelocity: sprint?.velocity_planned || 0,
              highlights: highlights || [],
              blockers: [],
              teamName: `${teamMembers.length} devs`,
              nextSprintGoal,
            });
            return { success: true, ...result, message: `Presentación del Sprint Review creada` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al crear presentación' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GOOGLE PEOPLE TOOL
      // ──────────────────────────────────────────
      searchContact: tool({
        description: 'Busca el email de una persona en los contactos de Google. Útil para autocompletar destinatarios.',
        parameters: z.object({
          query: z.string().describe('Nombre o parte del nombre a buscar'),
        }),
        execute: async ({ query }) => {
          if (!providerToken) return { error: 'Google Contacts no conectado. Iniciá sesión con Google.' };
          try {
            const contacts = await searchContacts({ accessToken: providerToken, query, maxResults: 5 });
            if (contacts.length === 0) return { found: false, message: `No encontré contactos para "${query}"` };
            return { found: true, contacts: contacts.map(c => ({ name: c.name, email: c.email, jobTitle: c.jobTitle })) };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al buscar contactos' }; }
        },
      }),

      // ──────────────────────────────────────────
      // GMAIL TOOL
      // ──────────────────────────────────────────
      // ──────────────────────────────────────────
      // KNOWLEDGE REPOSITORY TOOL
      // ──────────────────────────────────────────
      saveToKnowledge: tool({
        description: 'Guarda un archivo, texto o documento en el repositorio de conocimiento de un proyecto. Llamá esta tool cuando el usuario diga "guardá en el repositorio de [proyecto]", "añadí esto al repositorio", "guardá el archivo en [proyecto]", etc.',
        parameters: z.object({
          projectName: z.string().describe('Nombre del proyecto donde guardar (o parte del nombre)'),
          title: z.string().describe('Título para identificar el documento'),
          content: z.string().describe('Contenido completo a guardar'),
          type: z.enum(['note', 'document', 'context']).optional().default('document').describe('Tipo: document para archivos/docs, note para notas, context para contexto del proyecto'),
        }),
        execute: async ({ projectName, title, content, type }) => {
          try {
            const { data: project } = await supabase
              .from('projects').select('id, name')
              .eq('workspace_id', wId).ilike('name', `%${projectName}%`)
              .limit(1).single();
            if (!project) return { error: `No encontré el proyecto "${projectName}". Proyectos en el workspace: ${workspaceOverview || 'ninguno'}` };
            await supabase.from('project_knowledge').insert({
              project_id: project.id, workspace_id: wId,
              title, content: content.slice(0, 60000),
              type: type || 'document', created_by: user.id,
              source: 'ai_chat', tags: [],
            });
            void createNotification({ workspaceId: wId, userId: user.id, title: `Guardado en repositorio de ${project.name}`, body: title, type: 'knowledge_saved', link: `/projects/${project.id}/knowledge` });
            return { success: true, message: `Guardado en el repositorio de "${project.name}": ${title}` };
          } catch (e) { return { error: e instanceof Error ? e.message : 'Error al guardar en repositorio' }; }
        },
      }),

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
        user_id: user.id, content: last.content, is_ai_mention: true,
      });
    }
  }

  return result.toDataStreamResponse();
}
