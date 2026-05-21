// ============================================================
// SCRUM MCP - AI Scrum Master virtual
// ============================================================

import { quickGenerate } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';

const SCRUM_SYSTEM_PROMPT = `Eres un Scrum Master experto con 10 años de experiencia.
Respondes en español. Eres preciso, directo y orientado a resultados.
Tienes acceso completo al contexto del equipo, sprint actual, y backlog.
Tus respuestas siempre incluyen acciones concretas y medibles.`;

// ============================================================
// CREATE SPRINT
// ============================================================

export async function createSprint(params: {
  projectId: string;
  workspaceId: string;
  goal?: string;
  durationDays?: number;
  startDate?: string;
  taskIds?: string[];
  aiGenerate?: boolean;
}) {
  const supabase = await createServerSupabase();
  const { projectId, workspaceId, durationDays = 14, aiGenerate } = params;

  // Get last sprint number
  const { data: lastSprint } = await supabase
    .from('sprints')
    .select('sprint_number')
    .eq('project_id', projectId)
    .order('sprint_number', { ascending: false })
    .limit(1)
    .single();

  const sprintNumber = (lastSprint?.sprint_number || 0) + 1;
  const startDate = params.startDate ? new Date(params.startDate) : new Date();
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + durationDays);

  // AI generates sprint name and goal if requested
  let goal = params.goal;
  let sprintName = `Sprint ${sprintNumber}`;

  if (aiGenerate) {
    const { data: backlog } = await supabase
      .from('tasks')
      .select('title, priority, story_points')
      .eq('project_id', projectId)
      .eq('status', 'backlog')
      .order('priority', { ascending: true })
      .limit(20);

    const backlogSummary = backlog?.map(t => `- ${t.title} (${t.priority}, ${t.story_points || '?'} pts)`).join('\n') || 'Sin tareas';

    const aiResponse = await quickGenerate(
      'scrum',
      `Genera un objetivo claro para el Sprint ${sprintNumber} basado en este backlog:\n${backlogSummary}\n\nResponde con JSON: {"name": "Sprint X - Nombre corto", "goal": "Objetivo SMART del sprint en 1-2 oraciones"}`,
      SCRUM_SYSTEM_PROMPT,
      workspaceId
    );

    try {
      const parsed = JSON.parse(aiResponse.replace(/```json\n?|\n?```/g, '').trim());
      sprintName = parsed.name || sprintName;
      goal = parsed.goal || goal;
    } catch {
      // Use defaults if JSON parsing fails
    }
  }

  const { data: sprint, error } = await supabase
    .from('sprints')
    .insert({
      project_id: projectId,
      workspace_id: workspaceId,
      name: sprintName,
      goal,
      sprint_number: sprintNumber,
      start_date: startDate.toISOString().split('T')[0],
      end_date: endDate.toISOString().split('T')[0],
      status: 'planning',
    })
    .select()
    .single();

  if (error) throw new Error(`Error creating sprint: ${error.message}`);

  // Move selected tasks to sprint
  if (params.taskIds?.length) {
    await supabase
      .from('tasks')
      .update({ sprint_id: sprint.id })
      .in('id', params.taskIds);
  }

  return sprint;
}

// ============================================================
// CREATE TASK (AI-enhanced)
// ============================================================

export async function createTask(params: {
  projectId: string;
  workspaceId: string;
  sprintId?: string;
  title: string;
  description?: string;
  priority?: string;
  assigneeId?: string;
  storyPoints?: number;
  aiEnhance?: boolean;
  source?: string;
  createdBy?: string;
  labels?: string[];
  status?: string;
}) {
  const supabase = await createServerSupabase();
  const { aiEnhance } = params;

  let description = params.description;
  let storyPoints = params.storyPoints;

  if (aiEnhance) {
    const aiResponse = await quickGenerate(
      'scrum',
      `Mejora esta tarea Scrum y estima story points (Fibonacci: 1,2,3,5,8,13,21):
Título: "${params.title}"
Descripción actual: "${description || 'Sin descripción'}"

Responde con JSON:
{
  "description": "Descripción clara con criterios de aceptación",
  "story_points": 5,
  "acceptance_criteria": "Como [usuario], quiero [acción] para [beneficio]",
  "technical_notes": "Notas técnicas opcionales"
}`,
      SCRUM_SYSTEM_PROMPT,
      params.workspaceId
    );

    try {
      const parsed = JSON.parse(aiResponse.replace(/```json\n?|\n?```/g, '').trim());
      description = parsed.description || description;
      storyPoints = parsed.story_points || storyPoints;
    } catch {
      // Use original values
    }
  }

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({
      project_id: params.projectId,
      workspace_id: params.workspaceId,
      sprint_id: params.sprintId,
      title: params.title,
      description,
      priority: params.priority || 'medium',
      assignee_id: params.assigneeId,
      story_points: storyPoints,
      ai_generated: aiEnhance || false,
      source: params.source || 'manual',
      created_by: params.createdBy,
      labels: params.labels || [],
      status: params.status || (params.sprintId ? 'todo' : 'backlog'),
    })
    .select()
    .single();

  if (error) throw new Error(`Error creating task: ${error.message}`);
  return task;
}

// ============================================================
// ASSIGN TASK
// ============================================================

export async function assignTask(params: {
  taskId: string;
  workspaceId: string;
  assigneeId: string;
  reason?: string;
}) {
  const supabase = await createServerSupabase();

  const { error } = await supabase
    .from('tasks')
    .update({ assignee_id: params.assigneeId })
    .eq('id', params.taskId);

  if (error) throw new Error(`Error assigning task: ${error.message}`);

  // Create activity log
  await supabase.from('task_activities').insert({
    task_id: params.taskId,
    action: 'assignee_changed',
    new_value: params.assigneeId,
    metadata: { reason: params.reason, is_ai_action: true },
    is_ai_action: true,
  });

  return { success: true };
}

// ============================================================
// MOVE TASK (Status change)
// ============================================================

export async function moveTask(params: {
  taskId: string;
  newStatus: string;
  workspaceId: string;
}) {
  const supabase = await createServerSupabase();
  const updates: Record<string, unknown> = { status: params.newStatus };

  if (params.newStatus === 'in_progress') updates.started_at = new Date().toISOString();
  if (params.newStatus === 'done') updates.completed_at = new Date().toISOString();

  const { error } = await supabase.from('tasks').update(updates).eq('id', params.taskId);
  if (error) throw new Error(`Error moving task: ${error.message}`);
  return { success: true };
}

// ============================================================
// CALCULATE VELOCITY
// ============================================================

export async function calculateVelocity(params: {
  projectId: string;
  workspaceId: string;
  lastNSprints?: number;
}) {
  const supabase = await createServerSupabase();
  const n = params.lastNSprints || 5;

  const { data: sprints } = await supabase
    .from('sprints')
    .select('name, velocity_planned, velocity_completed, start_date, end_date, status')
    .eq('project_id', params.projectId)
    .eq('status', 'completed')
    .order('sprint_number', { ascending: false })
    .limit(n);

  if (!sprints?.length) return { velocity: 0, trend: 'stable', sprints: [] };

  const avgVelocity = sprints.reduce((sum, s) => sum + (s.velocity_completed || 0), 0) / sprints.length;

  // Calculate trend
  const recentAvg = sprints.slice(0, Math.ceil(n / 2))
    .reduce((sum, s) => sum + (s.velocity_completed || 0), 0) / Math.ceil(n / 2);
  const olderAvg = sprints.slice(Math.ceil(n / 2))
    .reduce((sum, s) => sum + (s.velocity_completed || 0), 0) / Math.floor(n / 2) || avgVelocity;

  const trend = recentAvg > olderAvg * 1.1 ? 'improving' : recentAvg < olderAvg * 0.9 ? 'declining' : 'stable';

  return {
    velocity: Math.round(avgVelocity),
    trend,
    sprints: sprints.map(s => ({
      name: s.name,
      planned: s.velocity_planned,
      completed: s.velocity_completed,
      completionRate: s.velocity_planned ? (s.velocity_completed / s.velocity_planned) : 0,
    })),
    recommendation: `Capacidad recomendada para próximo sprint: ${Math.round(avgVelocity * 0.9)} - ${Math.round(avgVelocity * 1.1)} puntos`,
  };
}

// ============================================================
// GENERATE RETROSPECTIVE
// ============================================================

export async function generateRetrospective(params: {
  sprintId: string;
  workspaceId: string;
  projectId: string;
}) {
  const supabase = await createServerSupabase();

  const [{ data: sprint }, { data: tasks }, { data: meetings }] = await Promise.all([
    supabase.from('sprints').select('*').eq('id', params.sprintId).single(),
    supabase.from('tasks').select('*').eq('sprint_id', params.sprintId),
    supabase.from('meetings').select('*')
      .eq('project_id', params.projectId)
      .eq('type', 'retrospective'),
  ]);

  const completedTasks = tasks?.filter(t => t.status === 'done') || [];
  const blockedTasks = tasks?.filter(t => t.status === 'cancelled' || t.blocked_by?.length > 0) || [];
  const incompleteTasks = tasks?.filter(t => !['done', 'cancelled'].includes(t.status)) || [];

  const sprintSummary = `
Sprint: ${sprint?.name}
Goal: ${sprint?.goal || 'Sin objetivo definido'}
Duración: ${sprint?.start_date} → ${sprint?.end_date}
Puntos planeados: ${sprint?.velocity_planned}
Puntos completados: ${sprint?.velocity_completed}
Completion rate: ${sprint?.velocity_planned ? Math.round((sprint.velocity_completed / sprint.velocity_planned) * 100) : 0}%
Tareas completadas: ${completedTasks.length}/${tasks?.length || 0}
Tareas bloqueadas: ${blockedTasks.length}
Tareas incompletas: ${incompleteTasks.map(t => t.title).join(', ') || 'Ninguna'}`;

  const retroContent = await quickGenerate(
    'scrum',
    `Genera una retrospectiva Scrum completa basada en estos datos:
${sprintSummary}

Formato markdown con estas secciones:
## ¿Qué salió bien? (Keep)
## ¿Qué mejorar? (Improve)
## ¿Qué parar? (Stop)
## ¿Qué intentar? (Try)
## Action Items (máx 5, con responsable y fecha)
## Métricas del sprint
## Recomendaciones para el próximo sprint`,
    SCRUM_SYSTEM_PROMPT,
    params.workspaceId
  );

  // Save as report
  const { data: report } = await supabase.from('reports').insert({
    workspace_id: params.workspaceId,
    project_id: params.projectId,
    sprint_id: params.sprintId,
    type: 'retrospective',
    title: `Retrospectiva - ${sprint?.name}`,
    content: retroContent,
    summary: `Retrospectiva automática generada por IA. Velocity: ${sprint?.velocity_completed}/${sprint?.velocity_planned} pts`,
    generated_by: 'groq',
    period_start: sprint?.start_date,
    period_end: sprint?.end_date,
  }).select().single();

  return { content: retroContent, report };
}

// ============================================================
// GENERATE DAILY SUMMARY
// ============================================================

export async function generateDailySummary(params: {
  projectId: string;
  sprintId: string;
  workspaceId: string;
}) {
  const supabase = await createServerSupabase();

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  const [{ data: tasks }, { data: sprint }, { data: recentActivity }] = await Promise.all([
    supabase.from('tasks').select('*, profiles!assignee_id(full_name)')
      .eq('sprint_id', params.sprintId),
    supabase.from('sprints').select('*').eq('id', params.sprintId).single(),
    supabase.from('task_activities').select('*, tasks!task_id(title)')
      .gte('created_at', yesterday.toISOString())
      .limit(20),
  ]);

  const byStatus = tasks?.reduce((acc, t) => {
    acc[t.status] = (acc[t.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>) || {};

  const blockers = tasks?.filter(t => t.blocked_by?.length > 0) || [];

  const summary = await quickGenerate(
    'scrum',
    `Genera el resumen del Daily Scrum para hoy:

Sprint: ${sprint?.name} (${sprint?.status})
Progress: ${byStatus.done || 0} done, ${byStatus.in_progress || 0} en progreso, ${byStatus.todo || 0} por hacer
Blockers: ${blockers.map(t => t.title).join(', ') || 'Ninguno'}
Actividad reciente: ${recentActivity?.length || 0} cambios

Genera un resumen ejecutivo conciso con:
- Estado del sprint (semáforo: 🟢 🟡 🔴)
- Logros de ayer
- Plan para hoy
- Blockers a resolver
- Alerta de riesgo si aplica`,
    SCRUM_SYSTEM_PROMPT,
    params.workspaceId
  );

  return {
    summary,
    metrics: {
      totalTasks: tasks?.length || 0,
      byStatus,
      blockersCount: blockers.length,
      velocity: sprint?.velocity_completed,
      velocityTarget: sprint?.velocity_planned,
    },
  };
}

// ============================================================
// DETECT BLOCKERS
// ============================================================

export async function detectBlockers(params: {
  sprintId: string;
  workspaceId: string;
}) {
  const supabase = await createServerSupabase();

  const { data: tasks } = await supabase
    .from('tasks')
    .select('*, profiles!assignee_id(full_name, email)')
    .eq('sprint_id', params.sprintId)
    .not('status', 'in', '["done", "cancelled"]');

  const today = new Date();
  const potentialBlockers = tasks?.filter(t => {
    const isOverdue = t.due_date && new Date(t.due_date) < today;
    const isStuck = t.updated_at && (today.getTime() - new Date(t.updated_at).getTime()) > 48 * 60 * 60 * 1000;
    const hasExplicitBlocker = t.blocked_by?.length > 0;
    return isOverdue || isStuck || hasExplicitBlocker;
  }) || [];

  if (!potentialBlockers.length) return { blockers: [], risk: 'low', recommendations: [] };

  const analysis = await quickGenerate(
    'risk',
    `Analiza estos posibles blockers en el sprint y clasifícalos:
${potentialBlockers.map(t => `- "${t.title}" | Estado: ${t.status} | Asignado: ${t.profiles?.full_name || 'Sin asignar'} | Vencimiento: ${t.due_date || 'Sin fecha'}`).join('\n')}

Responde con JSON:
{
  "blockers": [{"task": "título", "severity": "critical|high|medium", "reason": "razón", "recommendation": "acción"}],
  "risk": "low|medium|high|critical",
  "recommendations": ["recomendación 1", "recomendación 2"]
}`,
    SCRUM_SYSTEM_PROMPT,
    params.workspaceId
  );

  try {
    return JSON.parse(analysis.replace(/```json\n?|\n?```/g, '').trim());
  } catch {
    return { blockers: potentialBlockers.map(t => ({ task: t.title, severity: 'medium', reason: 'Análisis manual requerido' })), risk: 'medium', recommendations: [] };
  }
}
