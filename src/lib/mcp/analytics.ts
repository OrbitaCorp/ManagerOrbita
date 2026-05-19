// ============================================================
// ANALYTICS MCP - AI Business Intelligence Engine
// ============================================================

import { quickGenerate, routeAI } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';

const ANALYTICS_SYSTEM = `Eres un analista de datos empresariales experto en equipos de desarrollo de software.
Respondes en español. Usas datos concretos y métricas para hacer recomendaciones accionables.
Detectas patrones, riesgos y oportunidades de mejora con precisión.`;

// ============================================================
// DETECT PROJECT RISK
// ============================================================

export async function detectProjectRisk(params: {
  projectId: string;
  sprintId?: string;
  workspaceId: string;
}): Promise<{
  riskScore: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  riskFactors: string[];
  recommendations: string[];
  aiInsights: string;
}> {
  const supabase = await createServerSupabase();

  const [{ data: sprint }, { data: tasks }, { data: meetings }, { data: prevSprints }] = await Promise.all([
    supabase.from('sprints').select('*').eq('id', params.sprintId || '').single(),
    supabase.from('tasks').select('*').eq('sprint_id', params.sprintId || '').eq('project_id', params.projectId),
    supabase.from('meetings').select('ai_productivity_score, ai_sentiment').eq('project_id', params.projectId).order('created_at', { ascending: false }).limit(5),
    supabase.from('sprints').select('velocity_planned, velocity_completed, status')
      .eq('project_id', params.projectId).eq('status', 'completed').order('sprint_number', { ascending: false }).limit(3),
  ]);

  // Calculate risk indicators
  const today = new Date();
  const sprintEnd = sprint?.end_date ? new Date(sprint.end_date) : null;
  const daysRemaining = sprintEnd ? Math.ceil((sprintEnd.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)) : 0;
  const totalTasks = tasks?.length || 0;
  const doneTasks = tasks?.filter(t => t.status === 'done').length || 0;
  const blockedTasks = tasks?.filter(t => t.blocked_by?.length > 0).length || 0;
  const completionRate = totalTasks > 0 ? doneTasks / totalTasks : 0;
  const completedPoints = sprint?.velocity_completed || 0;
  const plannedPoints = sprint?.velocity_planned || 0;
  const velocityRatio = plannedPoints > 0 ? completedPoints / plannedPoints : 1;

  const avgProductivity = meetings?.length
    ? meetings.reduce((s, m) => s + (m.ai_productivity_score || 0.5), 0) / meetings.length
    : 0.5;

  const velocityTrend = prevSprints?.length
    ? prevSprints.reduce((s, sp) => s + (sp.velocity_planned > 0 ? sp.velocity_completed / sp.velocity_planned : 1), 0) / prevSprints.length
    : 1;

  // Risk score (0 = no risk, 1 = critical)
  let riskScore = 0;
  const riskFactors: string[] = [];

  if (daysRemaining > 0 && daysRemaining <= 3 && completionRate < 0.7) {
    riskScore += 0.35;
    riskFactors.push(`Solo ${daysRemaining} días restantes con ${Math.round(completionRate * 100)}% completado`);
  }

  if (blockedTasks > 0) {
    riskScore += Math.min(0.25, blockedTasks * 0.08);
    riskFactors.push(`${blockedTasks} tareas bloqueadas sin resolver`);
  }

  if (velocityRatio < 0.5 && plannedPoints > 0) {
    riskScore += 0.2;
    riskFactors.push(`Velocidad al ${Math.round(velocityRatio * 100)}% del objetivo`);
  }

  if (avgProductivity < 0.4) {
    riskScore += 0.1;
    riskFactors.push('Baja productividad detectada en reuniones recientes');
  }

  if (velocityTrend < 0.7) {
    riskScore += 0.1;
    riskFactors.push('Tendencia descendente en velocidad del equipo');
  }

  riskScore = Math.min(1, riskScore);
  const riskLevel = riskScore < 0.25 ? 'low' : riskScore < 0.5 ? 'medium' : riskScore < 0.75 ? 'high' : 'critical';

  const aiInsights = await quickGenerate(
    'analytics',
    `Analiza el riesgo del sprint con estos datos:
Risk Score: ${riskScore.toFixed(2)} (${riskLevel})
Factores de riesgo: ${riskFactors.join('; ')}
Completion rate: ${Math.round(completionRate * 100)}%
Días restantes: ${daysRemaining}
Velocidad actual vs planeada: ${Math.round(velocityRatio * 100)}%

Proporciona:
1. Diagnóstico preciso (2 oraciones)
2. Top 3 acciones inmediatas
3. Pronóstico del sprint`,
    ANALYTICS_SYSTEM,
    params.workspaceId
  );

  // Update sprint risk score
  if (params.sprintId) {
    await supabase.from('sprints').update({
      ai_risk_score: riskScore,
      ai_risk_factors: riskFactors,
      ai_recommendations: aiInsights,
    }).eq('id', params.sprintId);
  }

  return {
    riskScore,
    riskLevel,
    riskFactors,
    recommendations: [],
    aiInsights,
  };
}

// ============================================================
// DETECT BURNOUT
// ============================================================

export async function detectBurnout(params: {
  workspaceId: string;
  projectId?: string;
  periodDays?: number;
}): Promise<{
  teamBurnoutRisk: string;
  members: Array<{ userId: string; name: string; risk: string; indicators: string[] }>;
  recommendations: string[];
}> {
  const supabase = await createServerSupabase();
  const daysBack = params.periodDays || 30;
  const since = new Date();
  since.setDate(since.getDate() - daysBack);

  const { data: tasks } = await supabase
    .from('tasks')
    .select('assignee_id, status, story_points, due_date, completed_at, created_at, profiles!assignee_id(full_name)')
    .eq('workspace_id', params.workspaceId)
    .gte('created_at', since.toISOString())
    .not('assignee_id', 'is', null);

  if (!tasks?.length) return { teamBurnoutRisk: 'unknown', members: [], recommendations: [] };

  // Group by user
  const userMetrics: Record<string, {
    userId: string;
    name: string;
    totalTasks: number;
    doneTasks: number;
    overdueTasks: number;
    totalPoints: number;
    indicators: string[];
  }> = {};

  for (const task of tasks) {
    const uid = task.assignee_id;
    const name = (task.profiles as { full_name?: string } | null)?.full_name || uid;

    if (!userMetrics[uid]) {
      userMetrics[uid] = { userId: uid, name, totalTasks: 0, doneTasks: 0, overdueTasks: 0, totalPoints: 0, indicators: [] };
    }

    userMetrics[uid].totalTasks++;
    if (task.status === 'done') userMetrics[uid].doneTasks++;
    if (task.due_date && new Date(task.due_date) < new Date() && task.status !== 'done') {
      userMetrics[uid].overdueTasks++;
    }
    userMetrics[uid].totalPoints += task.story_points || 0;
  }

  const members = Object.values(userMetrics).map(m => {
    const indicators: string[] = [];
    let riskScore = 0;

    if (m.totalTasks > 15) { indicators.push(`Alta carga: ${m.totalTasks} tareas en ${daysBack} días`); riskScore += 0.3; }
    if (m.overdueTasks > 3) { indicators.push(`${m.overdueTasks} tareas vencidas`); riskScore += 0.3; }
    if (m.totalPoints > 80) { indicators.push(`${m.totalPoints} story points asignados`); riskScore += 0.2; }
    if (m.doneTasks / m.totalTasks < 0.5 && m.totalTasks > 5) {
      indicators.push('Baja tasa de completación');
      riskScore += 0.2;
    }

    const risk = riskScore < 0.3 ? 'low' : riskScore < 0.6 ? 'medium' : 'high';
    return { userId: m.userId, name: m.name, risk, indicators };
  });

  const highRiskCount = members.filter(m => m.risk === 'high').length;
  const teamBurnoutRisk = highRiskCount === 0 ? 'low' : highRiskCount <= 2 ? 'medium' : 'high';

  const recommendations = await quickGenerate(
    'analytics',
    `El equipo tiene riesgo de burnout ${teamBurnoutRisk}. Miembros en riesgo alto: ${members.filter(m => m.risk === 'high').map(m => m.name).join(', ')}.

Genera 3-5 recomendaciones específicas para el equipo y el Scrum Master.`,
    ANALYTICS_SYSTEM,
    params.workspaceId
  );

  return {
    teamBurnoutRisk,
    members,
    recommendations: recommendations.split('\n').filter(l => l.trim()),
  };
}

// ============================================================
// PRODUCTIVITY METRICS
// ============================================================

export async function productivityMetrics(params: {
  projectId: string;
  workspaceId: string;
  sprintId?: string;
}): Promise<Record<string, unknown>> {
  const supabase = await createServerSupabase();

  const [{ data: tasks }, { data: sprint }] = await Promise.all([
    supabase.from('tasks').select('*').eq('project_id', params.projectId)
      .eq(params.sprintId ? 'sprint_id' : 'project_id', params.sprintId || params.projectId),
    params.sprintId ? supabase.from('sprints').select('*').eq('id', params.sprintId).single() : Promise.resolve({ data: null }),
  ]);

  const completed = tasks?.filter(t => t.status === 'done') || [];
  const cycleTimes = completed
    .filter(t => t.started_at && t.completed_at)
    .map(t => (new Date(t.completed_at).getTime() - new Date(t.started_at).getTime()) / (1000 * 60 * 60 * 24));

  const avgCycleTime = cycleTimes.length ? cycleTimes.reduce((a, b) => a + b, 0) / cycleTimes.length : 0;

  const byPriority = tasks?.reduce((acc, t) => {
    acc[t.priority] = (acc[t.priority] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  return {
    totalTasks: tasks?.length || 0,
    completedTasks: completed.length,
    completionRate: tasks?.length ? completed.length / tasks.length : 0,
    avgCycleTimeDays: Math.round(avgCycleTime * 10) / 10,
    velocityCompleted: sprint?.velocity_completed || 0,
    velocityPlanned: sprint?.velocity_planned || 0,
    byPriority: byPriority || {},
    byStatus: tasks?.reduce((acc, t) => { acc[t.status] = (acc[t.status] || 0) + 1; return acc; }, {} as Record<string, number>),
  };
}

// ============================================================
// GENERATE EXECUTIVE INSIGHTS
// ============================================================

export async function generateExecutiveInsights(params: {
  workspaceId: string;
  projectIds?: string[];
  period?: string;
}) {
  const supabase = await createServerSupabase();

  const { data: projects } = await supabase
    .from('projects')
    .select('id, name, status')
    .eq('workspace_id', params.workspaceId)
    .eq('status', 'active');

  const { data: recentSprints } = await supabase
    .from('sprints')
    .select('name, velocity_planned, velocity_completed, status, ai_risk_score')
    .in('project_id', projects?.map(p => p.id) || [])
    .order('created_at', { ascending: false })
    .limit(10);

  const context = `
Proyectos activos: ${projects?.length || 0}
Sprints recientes: ${recentSprints?.map(s => `${s.name} (risk: ${s.ai_risk_score || 'N/A'})`).join(', ')}
Velocidad promedio: ${recentSprints?.length ? Math.round(recentSprints.reduce((s, sp) => s + (sp.velocity_completed || 0), 0) / recentSprints.length) : 0} pts/sprint`;

  return quickGenerate(
    'analytics',
    `Genera un resumen ejecutivo semanal para directivos:

${context}

Formato ejecutivo con:
## 📊 Estado General del Portafolio
## 🚀 Highlights de la Semana
## ⚠️ Riesgos y Alertas
## 💡 Recomendaciones Estratégicas
## 📈 Métricas Clave`,
    ANALYTICS_SYSTEM,
    params.workspaceId
  );
}

// ============================================================
// WORKLOAD ANALYSIS
// ============================================================

export async function workloadAnalysis(params: {
  workspaceId: string;
  sprintId?: string;
}) {
  const supabase = await createServerSupabase();

  const query = supabase
    .from('tasks')
    .select('assignee_id, status, story_points, priority, profiles!assignee_id(full_name, avatar_url)')
    .eq('workspace_id', params.workspaceId)
    .not('assignee_id', 'is', null);

  if (params.sprintId) query.eq('sprint_id', params.sprintId);
  else query.not('status', 'in', '["done","cancelled"]');

  const { data: tasks } = await query;

  const workloads: Record<string, {
    userId: string;
    name: string;
    avatar?: string;
    taskCount: number;
    totalPoints: number;
    byStatus: Record<string, number>;
    utilization: number;
  }> = {};

  for (const task of tasks || []) {
    const uid = task.assignee_id;
    const profile = task.profiles as { full_name?: string; avatar_url?: string } | null;

    if (!workloads[uid]) {
      workloads[uid] = {
        userId: uid,
        name: profile?.full_name || 'Unknown',
        avatar: profile?.avatar_url,
        taskCount: 0,
        totalPoints: 0,
        byStatus: {},
        utilization: 0,
      };
    }

    workloads[uid].taskCount++;
    workloads[uid].totalPoints += task.story_points || 0;
    workloads[uid].byStatus[task.status] = (workloads[uid].byStatus[task.status] || 0) + 1;
  }

  const maxPoints = Math.max(...Object.values(workloads).map(w => w.totalPoints), 1);
  for (const uid in workloads) {
    workloads[uid].utilization = workloads[uid].totalPoints / maxPoints;
  }

  return {
    members: Object.values(workloads).sort((a, b) => b.totalPoints - a.totalPoints),
    overloaded: Object.values(workloads).filter(w => w.utilization > 0.85).map(w => w.name),
    underloaded: Object.values(workloads).filter(w => w.utilization < 0.3).map(w => w.name),
  };
}
