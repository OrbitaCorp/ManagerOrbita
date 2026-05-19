'use client';

import { useState } from 'react';
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, AreaChart, Area, PieChart, Pie, Cell
} from 'recharts';
import {
  BarChart3, Sparkles, RefreshCw, AlertTriangle, TrendingUp,
  Users, Target, Zap, Activity, FileText, Bot, Brain
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Project { id: string; name: string; icon: string; color: string }
interface Sprint { id: string; name: string; velocity_planned: number; velocity_completed: number; ai_risk_score?: number }
interface Report { id: string; title: string; type: string; content: string; created_at: string }

interface AnalyticsClientProps {
  workspaceId: string;
  projects: Project[];
  recentSprints: Sprint[];
  recentReports: Report[];
}

const COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];

export function AnalyticsClient({ workspaceId, projects, recentSprints, recentReports }: AnalyticsClientProps) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id || '');
  const [loading, setLoading] = useState<string | null>(null);
  const [insights, setInsights] = useState('');
  const [riskData, setRiskData] = useState<Record<string, unknown> | null>(null);
  const [burnoutData, setBurnoutData] = useState<Record<string, unknown> | null>(null);
  const [workloadData, setWorkloadData] = useState<Record<string, unknown> | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'risk' | 'burnout' | 'workload' | 'reports'>('overview');

  const callAnalytics = async (action: string, stateKey: string) => {
    setLoading(action);
    try {
      const res = await fetch('/api/mcp/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, workspaceId, projectId: selectedProjectId }),
      });
      const data = await res.json();

      if (action === 'detectRisk') setRiskData(data);
      if (action === 'detectBurnout') setBurnoutData(data);
      if (action === 'workloadAnalysis') setWorkloadData(data);
      if (action === 'executiveInsights') setInsights(data.insights || '');

    } catch { toast.error('Error al ejecutar análisis'); }
    finally { setLoading(null); }
  };

  const avgVelocity = recentSprints.length
    ? Math.round(recentSprints.reduce((s, sp) => s + (sp.velocity_completed || 0), 0) / recentSprints.length)
    : 0;
  const avgCompletionRate = recentSprints.length
    ? Math.round(recentSprints.reduce((s, sp) => s + (sp.velocity_planned ? (sp.velocity_completed || 0) / sp.velocity_planned : 0), 0) / recentSprints.length * 100)
    : 0;

  const velocityData = recentSprints.slice(0, 8).reverse().map(s => ({
    name: s.name.replace('Sprint ', 'S'),
    Planeado: s.velocity_planned || 0,
    Completado: s.velocity_completed || 0,
    Riesgo: Math.round((s.ai_risk_score || 0) * 100),
  }));

  const riskPieData = riskData ? [
    { name: 'Riesgo', value: Math.round(((riskData.riskScore as number) || 0) * 100) },
    { name: 'Seguro', value: 100 - Math.round(((riskData.riskScore as number) || 0) * 100) },
  ] : [];

  const TABS = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'risk', label: 'Riesgo Sprint', icon: AlertTriangle },
    { id: 'burnout', label: 'Burnout', icon: Brain },
    { id: 'workload', label: 'Carga trabajo', icon: Users },
    { id: 'reports', label: 'Reportes', icon: FileText },
  ] as const;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BarChart3 size={24} className="text-indigo-400" />
            Analytics IA
          </h1>
          <p className="text-muted-foreground text-sm">Análisis empresarial impulsado por Gemini y DeepSeek</p>
        </div>
        <div className="flex items-center gap-3">
          {projects.length > 0 && (
            <select
              value={selectedProjectId}
              onChange={e => setSelectedProjectId(e.target.value)}
              className="px-3 py-2 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none"
            >
              {projects.map(p => (
                <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
              ))}
            </select>
          )}
          <button
            onClick={() => callAnalytics('executiveInsights', 'insights')}
            disabled={loading === 'executiveInsights'}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 text-white rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-60"
          >
            {loading === 'executiveInsights' ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
            Insights Ejecutivos
          </button>
        </div>
      </div>

      {/* Executive Insights */}
      {insights && (
        <div className="bg-gradient-to-br from-indigo-500/5 to-purple-500/5 border border-indigo-500/20 rounded-xl p-5 animate-fade-in">
          <h3 className="font-semibold flex items-center gap-2 mb-3">
            <Bot size={16} className="text-indigo-400" />
            Insights Ejecutivos IA
          </h3>
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{insights}</ReactMarkdown>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-muted/50 p-1 rounded-xl">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setActiveTab(id)}
            className={cn('flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-medium transition-all',
              activeTab === id ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Icon size={13} />
            <span className="hidden sm:block">{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Velocity Chart */}
          {velocityData.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5">
              <h3 className="font-semibold text-sm mb-4 flex items-center gap-2">
                <TrendingUp size={16} className="text-green-400" />
                Velocidad del equipo (últimos sprints)
              </h3>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={velocityData}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} className="text-muted-foreground" />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px', fontSize: '12px' }}
                  />
                  <Bar dataKey="Planeado" fill="#6366f1" opacity={0.6} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Completado" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Sprint Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Velocidad promedio', value: `${avgVelocity} pts`, icon: Zap, color: 'text-indigo-400' },
              { label: 'Sprints analizados', value: recentSprints.length.toString(), icon: Activity, color: 'text-blue-400' },
              { label: 'Proyectos activos', value: projects.length.toString(), icon: Target, color: 'text-green-400' },
              { label: 'Completion rate', value: recentSprints.length ? `${avgCompletionRate}%` : 'N/A', icon: TrendingUp, color: 'text-purple-400' },
            ].map(({ label, value, icon: Icon, color }) => (
              <div key={label} className="metric-card">
                <Icon size={20} className={cn(color, 'mb-2')} />
                <div className="text-2xl font-bold">{value}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'risk' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Análisis de Riesgo del Sprint</h3>
            <button
              onClick={() => callAnalytics('detectRisk', 'risk')}
              disabled={loading === 'detectRisk'}
              className="flex items-center gap-2 px-3 py-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-500 rounded-lg text-sm hover:bg-indigo-500/20 disabled:opacity-50"
            >
              {loading === 'detectRisk' ? <RefreshCw size={14} className="animate-spin" /> : <Sparkles size={14} />}
              Analizar riesgo
            </button>
          </div>
          {riskData && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-fade-in">
              <div className="bg-card border border-border rounded-xl p-5">
                <h4 className="font-medium text-sm mb-4">Score de riesgo</h4>
                <div className="flex items-center justify-center">
                  <div style={{ width: 200, height: 200 }}>
                    <ResponsiveContainer>
                      <PieChart>
                        <Pie data={riskPieData} cx="50%" cy="50%" innerRadius={60} outerRadius={80} dataKey="value">
                          {riskPieData.map((_, i) => (
                            <Cell key={i} fill={i === 0 ? (riskData.riskLevel === 'critical' ? '#ef4444' : riskData.riskLevel === 'high' ? '#f97316' : riskData.riskLevel === 'medium' ? '#eab308' : '#10b981') : '#1f2937'} />
                          ))}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="ml-4">
                    <div className="text-4xl font-bold">{Math.round(((riskData.riskScore as number) || 0) * 100)}%</div>
                    <div className={cn('text-sm font-medium mt-1', {
                      'text-green-500': riskData.riskLevel === 'low',
                      'text-yellow-500': riskData.riskLevel === 'medium',
                      'text-orange-500': riskData.riskLevel === 'high',
                      'text-red-500': riskData.riskLevel === 'critical',
                    })}>{(riskData.riskLevel as string)?.toUpperCase()}</div>
                  </div>
                </div>
              </div>
              <div className="bg-card border border-border rounded-xl p-5">
                <h4 className="font-medium text-sm mb-3">Factores de riesgo</h4>
                <div className="space-y-2">
                  {(riskData.riskFactors as string[] || []).map((factor, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <AlertTriangle size={14} className="text-orange-400 flex-shrink-0 mt-0.5" />
                      <p className="text-sm text-muted-foreground">{factor}</p>
                    </div>
                  ))}
                </div>
                {(riskData.aiInsights as string | null) && (
                  <div className="mt-4 p-3 bg-indigo-500/5 rounded-lg">
                    <p className="text-xs text-indigo-400 font-medium mb-1">💡 Recomendación IA</p>
                    <p className="text-xs text-muted-foreground">{riskData.aiInsights as string}</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'burnout' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Detección de Burnout del Equipo</h3>
            <button onClick={() => callAnalytics('detectBurnout', 'burnout')} disabled={loading === 'detectBurnout'}
              className="flex items-center gap-2 px-3 py-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-500 rounded-lg text-sm hover:bg-indigo-500/20 disabled:opacity-50">
              {loading === 'detectBurnout' ? <RefreshCw size={14} className="animate-spin" /> : <Brain size={14} />}
              Analizar equipo
            </button>
          </div>
          {burnoutData && (
            <div className="space-y-4 animate-fade-in">
              <div className={cn('p-4 rounded-xl border', {
                'bg-green-50 border-green-200 dark:bg-green-900/10 dark:border-green-800/30': burnoutData.teamBurnoutRisk === 'low',
                'bg-yellow-50 border-yellow-200 dark:bg-yellow-900/10 dark:border-yellow-800/30': burnoutData.teamBurnoutRisk === 'medium',
                'bg-red-50 border-red-200 dark:bg-red-900/10 dark:border-red-800/30': burnoutData.teamBurnoutRisk === 'high',
              })}>
                <h4 className="font-semibold">Riesgo del equipo: {(burnoutData.teamBurnoutRisk as string)?.toUpperCase()}</h4>
              </div>
              <div className="grid gap-3">
                {(burnoutData.members as Record<string, unknown>[] || []).map((member) => (
                  <div key={member.userId as string} className="bg-card border border-border rounded-lg p-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
                      {(member.name as string)?.[0]?.toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium">{member.name as string}</p>
                      <p className="text-xs text-muted-foreground">{(member.indicators as string[] || []).slice(0, 2).join(' · ')}</p>
                    </div>
                    <span className={cn('text-xs px-2 py-1 rounded-full font-medium', {
                      'risk-badge-low': member.risk === 'low',
                      'risk-badge-medium': member.risk === 'medium',
                      'risk-badge-high': member.risk === 'high',
                    })}>
                      {member.risk as string}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'workload' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Análisis de Carga de Trabajo</h3>
            <button onClick={() => callAnalytics('workloadAnalysis', 'workload')} disabled={loading === 'workloadAnalysis'}
              className="flex items-center gap-2 px-3 py-2 bg-indigo-500/10 border border-indigo-500/30 text-indigo-500 rounded-lg text-sm hover:bg-indigo-500/20 disabled:opacity-50">
              {loading === 'workloadAnalysis' ? <RefreshCw size={14} className="animate-spin" /> : <Users size={14} />}
              Analizar carga
            </button>
          </div>
          {workloadData && (
            <div className="space-y-3 animate-fade-in">
              {(workloadData.overloaded as string[] || []).length > 0 && (
                <div className="p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/30 rounded-lg">
                  <p className="text-sm text-red-600 dark:text-red-400">⚠️ Sobrecargados: {(workloadData.overloaded as string[]).join(', ')}</p>
                </div>
              )}
              {(workloadData.underloaded as string[] || []).length > 0 && (
                <div className="p-3 bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/30 rounded-lg">
                  <p className="text-sm text-blue-600 dark:text-blue-400">💡 Con capacidad disponible: {(workloadData.underloaded as string[]).join(', ')}</p>
                </div>
              )}
              {(workloadData.members as Record<string, unknown>[] || []).map((member) => (
                <div key={member.userId as string} className="bg-card border border-border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-white text-xs font-medium">
                        {(member.name as string)?.[0]?.toUpperCase()}
                      </div>
                      <span className="text-sm font-medium">{member.name as string}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{member.totalTasks as number} tareas · {member.totalPoints as number} pts</span>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                    <div className={cn('h-full rounded-full transition-all',
                      (member.utilization as number) > 0.85 ? 'bg-red-500' : (member.utilization as number) > 0.6 ? 'bg-yellow-500' : 'bg-green-500'
                    )} style={{ width: `${Math.round((member.utilization as number) * 100)}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{Math.round((member.utilization as number) * 100)}% utilización</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-3">
          <h3 className="font-semibold">Reportes generados</h3>
          {recentReports.length === 0 ? (
            <div className="text-center py-12">
              <FileText size={32} className="text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground text-sm">Sin reportes generados aún</p>
              <p className="text-xs text-muted-foreground mt-1">Genera retrospectivas y reportes ejecutivos desde el chat IA</p>
            </div>
          ) : recentReports.map(report => (
            <div key={report.id} className="bg-card border border-border rounded-lg p-4 hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between mb-2">
                <h4 className="font-medium text-sm">{report.title}</h4>
                <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{report.type.replace('_', ' ')}</span>
              </div>
              <p className="text-xs text-muted-foreground">{new Date(report.created_at).toLocaleDateString('es', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
