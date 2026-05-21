// ============================================================
// KNOWLEDGE MCP - Base de conocimiento por proyecto
// ============================================================

import { createServerSupabase } from '@/lib/supabase/server';

export type KnowledgeType = 'note' | 'document' | 'meeting_summary' | 'sprint_summary' | 'context';

export interface KnowledgeEntry {
  id: string;
  project_id: string;
  workspace_id: string;
  type: KnowledgeType;
  title: string;
  content: string;
  source: string;
  file_url?: string;
  file_name?: string;
  created_by?: string;
  created_at: string;
}

// ============================================================
// SAVE KNOWLEDGE ENTRY
// ============================================================

export async function saveKnowledge(params: {
  projectId: string;
  workspaceId: string;
  type: KnowledgeType;
  title: string;
  content: string;
  source: string;
  fileUrl?: string;
  fileName?: string;
  createdBy?: string;
}) {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from('project_knowledge')
    .insert({
      project_id: params.projectId,
      workspace_id: params.workspaceId,
      type: params.type,
      title: params.title,
      content: params.content,
      source: params.source,
      file_url: params.fileUrl,
      file_name: params.fileName,
      created_by: params.createdBy,
    })
    .select()
    .single();

  if (error) throw new Error(`Error saving knowledge: ${error.message}`);
  return data;
}

// ============================================================
// ORBITA BASE CONTEXT (hardcoded — always injected)
// ============================================================

export const ORBITA_CONTEXT = `Orbita es una plataforma SaaS argentina multirubro que permite a emprendedores y comercios de cualquier tipo establecer y administrar su presencia digital completa desde un único lugar, mediante una suscripción mensual accesible.
La plataforma es modular y se adapta a distintos rubros sin desarrollos a medida.
Cada módulo incluye: sitio web propio, catálogo de productos/servicios, gestión de ventas, stock, pagos, turnos según el rubro, y panel de KPIs.
Módulos actuales: Tiendas (comercios con productos físicos o digitales) y Barberías (servicios con gestión de turnos).
El equipo de Orbita Corp usa este Manager para gestionar el desarrollo interno de la plataforma.`;

// ============================================================
// WORKSPACE OVERVIEW (global brain — all projects)
// ============================================================

export async function getWorkspaceOverview(workspaceId: string): Promise<string> {
  const supabase = await createServerSupabase();

  // All projects
  const { data: projects } = await supabase
    .from('projects')
    .select('id, name, description, status')
    .eq('workspace_id', workspaceId)
    .order('created_at', { ascending: false });

  if (!projects || projects.length === 0) return '';

  // Active sprints for all projects
  const projectIds = projects.map(p => p.id);
  const { data: activeSprints } = await supabase
    .from('sprints')
    .select('project_id, name, goal, velocity_planned, velocity_completed, end_date')
    .in('project_id', projectIds)
    .eq('status', 'active');

  // Task counts per project
  const { data: taskCounts } = await supabase
    .from('tasks')
    .select('project_id, status')
    .in('project_id', projectIds);

  const sprintByProject = Object.fromEntries(
    (activeSprints || []).map(s => [s.project_id, s])
  );

  const countByProject: Record<string, Record<string, number>> = {};
  for (const t of (taskCounts || [])) {
    if (!countByProject[t.project_id]) countByProject[t.project_id] = {};
    countByProject[t.project_id][t.status] = (countByProject[t.project_id][t.status] || 0) + 1;
  }

  const lines = projects.map(p => {
    const sprint = sprintByProject[p.id];
    const counts = countByProject[p.id] || {};
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const done = counts['done'] || 0;
    const inProgress = counts['in_progress'] || 0;

    let line = `- **${p.name}** (${p.status}) | ${inProgress} en progreso, ${done} completadas de ${total}`;

    if (sprint) {
      line += ` | Sprint activo: "${sprint.name}"`;
      if (sprint.goal) line += ` (objetivo: ${sprint.goal})`;
      line += ` ${sprint.velocity_completed || 0}/${sprint.velocity_planned || 0} pts`;
      if (sprint.end_date) line += ` → vence ${new Date(sprint.end_date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;
    } else {
      line += ` | Sin sprint activo`;
    }

    return line;
  });

  return `## PROYECTOS DEL EQUIPO (${projects.length} total)\n${lines.join('\n')}`;
}

// ============================================================
// GET PROJECT CONTEXT (for AI injection)
// ============================================================

export async function getProjectContext(projectId: string, workspaceId: string): Promise<string> {
  const supabase = await createServerSupabase();

  // Get workspace AI context (what is this company)
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('name, ai_context')
    .eq('id', workspaceId)
    .single();

  // Get project details
  const { data: project } = await supabase
    .from('projects')
    .select('name, description')
    .eq('id', projectId)
    .single();

  // Get recent knowledge entries (last 4 most relevant, short content)
  const { data: entries } = await supabase
    .from('project_knowledge')
    .select('type, title, content, created_at')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(4);

  // Get active sprint info
  const { data: sprint } = await supabase
    .from('sprints')
    .select('name, goal, start_date, end_date, velocity_planned, velocity_completed')
    .eq('project_id', projectId)
    .eq('status', 'active')
    .single();

  // Get recent tasks (last 6)
  const { data: tasks } = await supabase
    .from('tasks')
    .select('title, status, priority')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(6);

  // Build context string
  const parts: string[] = [];

  if (workspace?.ai_context) {
    parts.push(`## EMPRESA\n${workspace.ai_context}`);
  } else if (workspace?.name) {
    parts.push(`## EMPRESA\nWorkspace: ${workspace.name}`);
  }

  if (project) {
    parts.push(`## PROYECTO ACTUAL\nNombre: ${project.name}\n${project.description ? `Descripción: ${project.description}` : ''}`);
  }

  if (sprint) {
    parts.push(`## SPRINT ACTIVO\nNombre: ${sprint.name}\nObjetivo: ${sprint.goal || 'Sin objetivo definido'}\nVelocidad: ${sprint.velocity_completed || 0}/${sprint.velocity_planned || 0} pts\nFecha fin: ${sprint.end_date || 'N/A'}`);
  }

  if (tasks && tasks.length > 0) {
    const taskLines = tasks.map(t => `- [${t.status}] ${t.title} (${t.priority})`).join('\n');
    parts.push(`## TAREAS RECIENTES\n${taskLines}`);
  }

  if (entries && entries.length > 0) {
    const knowledgeParts = entries.map(e => {
      const labelMap: Record<string, string> = {
        note: '📝 Nota',
        document: '📄 Documento',
        meeting_summary: '🎙️ Reunión',
        sprint_summary: '🏃 Sprint',
        context: '🏢 Contexto',
      };
      const label = labelMap[e.type as string] || '📎';
      const date = new Date(e.created_at).toLocaleDateString('es', { day: 'numeric', month: 'short' });
      return `### ${label}: ${e.title} (${date})\n${e.content.slice(0, 300)}${e.content.length > 300 ? '…' : ''}`;
    });
    parts.push(`## BASE DE CONOCIMIENTO\n${knowledgeParts.join('\n\n')}`);
  }

  return parts.join('\n\n');
}

// ============================================================
// GET WORKSPACE CONTEXT ONLY (without project)
// ============================================================

export async function getWorkspaceContext(workspaceId: string): Promise<string> {
  const supabase = await createServerSupabase();
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('name, ai_context')
    .eq('id', workspaceId)
    .single();

  if (!workspace?.ai_context) return '';
  return `## CONTEXTO DE LA EMPRESA\n${workspace.ai_context}`;
}

// ============================================================
// AUTO-SAVE MEETING SUMMARY TO KNOWLEDGE
// ============================================================

export async function saveMeetingToKnowledge(params: {
  projectId?: string;
  workspaceId: string;
  meetingTitle: string;
  summary: string;
  decisions?: unknown[];
  actionItems?: unknown[];
  createdBy?: string;
}) {
  if (!params.projectId) return;

  const decisionsText = Array.isArray(params.decisions) && params.decisions.length > 0
    ? `\n\nDecisiones:\n${(params.decisions as Array<{decision: string}>).map(d => `- ${d.decision}`).join('\n')}`
    : '';

  const actionItemsText = Array.isArray(params.actionItems) && params.actionItems.length > 0
    ? `\n\nAction Items:\n${(params.actionItems as Array<{title: string; assignee_name?: string}>).map(a => `- ${a.title}${a.assignee_name ? ` (${a.assignee_name})` : ''}`).join('\n')}`
    : '';

  return saveKnowledge({
    projectId: params.projectId,
    workspaceId: params.workspaceId,
    type: 'meeting_summary',
    title: `Reunión: ${params.meetingTitle}`,
    content: params.summary + decisionsText + actionItemsText,
    source: 'meeting',
    createdBy: params.createdBy,
  });
}

// ============================================================
// AUTO-SAVE SPRINT SUMMARY TO KNOWLEDGE
// ============================================================

export async function saveSprintToKnowledge(params: {
  projectId: string;
  workspaceId: string;
  sprintName: string;
  goal?: string;
  velocityPlanned?: number;
  velocityCompleted?: number;
  completedTasks?: unknown[];
  createdBy?: string;
}) {
  const lines = [
    `Sprint: ${params.sprintName}`,
    params.goal ? `Objetivo: ${params.goal}` : '',
    `Velocidad: ${params.velocityCompleted || 0}/${params.velocityPlanned || 0} puntos`,
  ].filter(Boolean);

  if (Array.isArray(params.completedTasks) && params.completedTasks.length > 0) {
    const taskList = (params.completedTasks as Array<{title: string}>)
      .map(t => `- ${t.title}`)
      .join('\n');
    lines.push(`\nTareas completadas:\n${taskList}`);
  }

  return saveKnowledge({
    projectId: params.projectId,
    workspaceId: params.workspaceId,
    type: 'sprint_summary',
    title: `Sprint cerrado: ${params.sprintName}`,
    content: lines.join('\n'),
    source: 'sprint',
    createdBy: params.createdBy,
  });
}
