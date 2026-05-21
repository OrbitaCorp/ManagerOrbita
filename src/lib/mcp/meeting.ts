// ============================================================
// MEETING MCP - AI Meeting Manager & Processor
// ============================================================

import { quickGenerate } from '@/lib/ai/router';
import { createServerSupabase } from '@/lib/supabase/server';
import { createSprint, createTask } from './scrum';
import { saveMeetingToKnowledge } from './knowledge';

const MEETING_SYSTEM_PROMPT = `Eres un asistente experto en facilitación de reuniones y gestión de proyectos.
Respondes en español. Eres conciso, preciso y orientado a acciones.
Extraes información clave de conversaciones y la conviertes en decisiones concretas.`;

// ============================================================
// CREATE MEETING
// ============================================================

export async function createMeeting(params: {
  workspaceId: string;
  projectId?: string;
  sprintId?: string;
  organizerId: string;
  title: string;
  type: string;
  scheduledStart: string;
  scheduledEnd: string;
  attendeeIds?: string[];
  description?: string;
  createGoogleMeet?: boolean;
}) {
  const supabase = await createServerSupabase();

  let googleMeetUrl: string | undefined;
  let googleCalendarEventId: string | undefined;

  // Create Google Meet if requested and calendar integration is configured
  if (params.createGoogleMeet) {
    try {
      const { createGoogleMeet: createMeetLink } = await import('@/lib/google/calendar');
      const meetData = await createMeetLink({
        title: params.title,
        startTime: params.scheduledStart,
        endTime: params.scheduledEnd,
        attendeeEmails: [], // Would need to fetch emails from attendeeIds
        organizerId: params.organizerId,
      });
      googleMeetUrl = meetData.meetUrl ?? undefined;
      googleCalendarEventId = meetData.calendarEventId ?? undefined;
    } catch {
      console.warn('Google Meet creation failed, continuing without it');
    }
  }

  const { data: meeting, error } = await supabase
    .from('meetings')
    .insert({
      workspace_id: params.workspaceId,
      project_id: params.projectId,
      sprint_id: params.sprintId,
      organizer_id: params.organizerId,
      title: params.title,
      type: params.type,
      description: params.description,
      scheduled_start: params.scheduledStart,
      scheduled_end: params.scheduledEnd,
      attendee_ids: params.attendeeIds || [],
      google_meet_url: googleMeetUrl,
      google_calendar_event_id: googleCalendarEventId,
      status: 'scheduled',
    })
    .select()
    .single();

  if (error) throw new Error(`Error creating meeting: ${error.message}`);
  return meeting;
}

// ============================================================
// PROCESS MEETING TRANSCRIPT (Full AI Pipeline)
// ============================================================
// Meeting → Transcript → Mistral summary → Qwen tasks → Gemini analytics

export async function processMeetingTranscript(params: {
  meetingId: string;
  workspaceId: string;
  transcript: string;
  projectId?: string;
  sprintId?: string;
  autoCreateTasks?: boolean;
}) {
  const supabase = await createServerSupabase();

  // Update meeting status
  await supabase.from('meetings')
    .update({ status: 'in_progress', processing_status: 'processing', transcript_raw: params.transcript })
    .eq('id', params.meetingId);

  try {
    // Step 1: Summarize the meeting (Meeting MCP → Mistral/Groq)
    const summary = await quickGenerate(
      'meeting',
      `Resume esta transcripción de reunión de manera clara y concisa:

TRANSCRIPCIÓN:
${params.transcript.slice(0, 8000)} ${params.transcript.length > 8000 ? '...[truncado]' : ''}

Proporciona:
## Resumen Ejecutivo (3-5 oraciones)
## Temas Tratados
## Decisiones Tomadas
## Preguntas sin Resolver`,
      MEETING_SYSTEM_PROMPT,
      params.workspaceId
    );

    // Step 2: Extract action items & tasks (Scrum MCP → Groq/DeepSeek)
    const actionItemsJson = await quickGenerate(
      'scrum',
      `Extrae todos los action items y tareas de esta transcripción:

${params.transcript.slice(0, 6000)}

Responde SOLO con JSON válido:
{
  "action_items": [
    {
      "title": "Título corto de la tarea",
      "description": "Descripción detallada",
      "assignee_name": "Nombre del responsable o null",
      "due_date": "YYYY-MM-DD o null",
      "priority": "critical|high|medium|low",
      "story_points": 3
    }
  ],
  "decisions": [
    {"decision": "Decisión tomada", "context": "Contexto", "made_by": "nombre o null"}
  ],
  "blockers": [
    {"description": "Descripción del blocker", "assignee": "nombre o null", "severity": "high|medium|low"}
  ],
  "key_points": ["punto 1", "punto 2"]
}`,
      'Eres un experto en extracción de información de reuniones. Responde SOLO con JSON válido.',
      params.workspaceId
    );

    // Step 3: Analyze productivity & risk (Analytics MCP → Gemini)
    const analyticsJson = await quickGenerate(
      'analytics',
      `Analiza el sentiment y productividad de esta reunión:

RESUMEN: ${summary.slice(0, 2000)}

Responde con JSON:
{
  "sentiment_score": 0.7,
  "productivity_score": 0.8,
  "risk_indicators": ["riesgo 1", "riesgo 2"],
  "team_engagement": "high|medium|low",
  "recommendations": ["recomendación 1"]
}`,
      'Eres un analista de productividad empresarial.',
      params.workspaceId
    );

    // Parse responses
    let actionItemsData = { action_items: [], decisions: [], blockers: [], key_points: [] };
    let analyticsData = { sentiment_score: 0.5, productivity_score: 0.5, risk_indicators: [], recommendations: [] };

    try {
      actionItemsData = JSON.parse(actionItemsJson.replace(/```json\n?|\n?```/g, '').trim());
    } catch { /* Use defaults */ }

    try {
      analyticsData = JSON.parse(analyticsJson.replace(/```json\n?|\n?```/g, '').trim());
    } catch { /* Use defaults */ }

    // Step 4: Auto-create tasks from meeting if requested
    let createdTasks: unknown[] = [];
    if (params.autoCreateTasks && params.projectId && actionItemsData.action_items.length > 0) {
      const taskPromises = actionItemsData.action_items.slice(0, 10).map((item: {
        title: string;
        description?: string;
        priority?: string;
        story_points?: number;
      }) =>
        createTask({
          projectId: params.projectId!,
          workspaceId: params.workspaceId,
          sprintId: params.sprintId,
          title: item.title,
          description: item.description,
          priority: item.priority || 'medium',
          storyPoints: item.story_points,
          source: 'meeting',
          aiEnhance: false,
        }).catch(() => null)
      );
      createdTasks = (await Promise.all(taskPromises)).filter(Boolean);
    }

    // Auto-save meeting summary to project knowledge base
    if (params.projectId) {
      try {
        const { data: meeting } = await supabase.from('meetings').select('title').eq('id', params.meetingId).single();
        await saveMeetingToKnowledge({
          projectId: params.projectId,
          workspaceId: params.workspaceId,
          meetingTitle: meeting?.title || 'Reunión',
          summary,
          decisions: actionItemsData.decisions,
          actionItems: actionItemsData.action_items,
        });
      } catch {
        // Non-critical: continue even if knowledge save fails
      }
    }

    // Update meeting with all AI-generated data
    await supabase.from('meetings').update({
      ai_summary: summary,
      ai_action_items: actionItemsData.action_items,
      ai_decisions: actionItemsData.decisions,
      ai_blockers: actionItemsData.blockers,
      ai_key_points: actionItemsData.key_points,
      ai_sentiment: analyticsData.sentiment_score,
      ai_productivity_score: analyticsData.productivity_score,
      processing_status: 'completed',
      status: 'completed',
      actual_end: new Date().toISOString(),
    }).eq('id', params.meetingId);

    return {
      summary,
      actionItems: actionItemsData.action_items,
      decisions: actionItemsData.decisions,
      blockers: actionItemsData.blockers,
      keyPoints: actionItemsData.key_points,
      analytics: analyticsData,
      createdTasksCount: createdTasks.length,
    };

  } catch (error) {
    await supabase.from('meetings')
      .update({ processing_status: 'failed' })
      .eq('id', params.meetingId);
    throw error;
  }
}

// ============================================================
// SUMMARIZE MEETING (Quick, from text)
// ============================================================

export async function summarizeMeeting(params: {
  transcript: string;
  meetingType: string;
  workspaceId: string;
  language?: string;
}) {
  return quickGenerate(
    'meeting',
    `Resume esta ${params.meetingType} de manera ejecutiva:

${params.transcript.slice(0, 6000)}

Formato:
## 📋 Resumen (2-3 oraciones)
## ✅ Decisiones
## 🎯 Action Items
## ⚠️ Riesgos identificados
## 📊 Estado del equipo`,
    MEETING_SYSTEM_PROMPT,
    params.workspaceId
  );
}

// ============================================================
// SCHEDULE DAILY STANDUP
// ============================================================

export async function scheduleRecurringMeeting(params: {
  workspaceId: string;
  projectId: string;
  organizerId: string;
  type: 'daily' | 'weekly' | 'planning' | 'retrospective';
  time: string; // HH:MM
  timezone: string;
  daysOfWeek?: number[]; // 1=Monday, 5=Friday
}) {
  const supabase = await createServerSupabase();

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const [hours, minutes] = params.time.split(':').map(Number);
  tomorrow.setHours(hours, minutes, 0, 0);

  const endTime = new Date(tomorrow);
  const duration = params.type === 'daily' ? 15 : params.type === 'weekly' ? 60 : 90;
  endTime.setMinutes(endTime.getMinutes() + duration);

  const titles: Record<string, string> = {
    daily: 'Daily Standup',
    weekly: 'Weekly Review',
    planning: 'Sprint Planning',
    retrospective: 'Sprint Retrospective',
  };

  return createMeeting({
    workspaceId: params.workspaceId,
    projectId: params.projectId,
    organizerId: params.organizerId,
    title: titles[params.type] || 'Reunión',
    type: params.type,
    scheduledStart: tomorrow.toISOString(),
    scheduledEnd: endTime.toISOString(),
    createGoogleMeet: true,
  });
}

// ============================================================
// GENERATE ACTION ITEMS from context
// ============================================================

export async function generateActionItems(params: {
  context: string;
  workspaceId: string;
  projectId?: string;
}) {
  const result = await quickGenerate(
    'meeting',
    `Extrae action items concretos de este contexto:

${params.context}

Responde con JSON:
{
  "action_items": [
    {"title": "...", "assignee": "...", "due_date": "...", "priority": "high|medium|low"}
  ]
}`,
    MEETING_SYSTEM_PROMPT,
    params.workspaceId
  );

  try {
    return JSON.parse(result.replace(/```json\n?|\n?```/g, '').trim());
  } catch {
    return { action_items: [] };
  }
}

// ============================================================
// CANCEL MEETING
// ============================================================

export async function cancelMeeting(params: {
  meetingId: string;
  workspaceId: string;
  accessToken?: string;
  sendNotifications?: boolean;
}) {
  const supabase = await createServerSupabase();

  // Get meeting to retrieve Google Calendar event ID
  const { data: meeting, error: fetchError } = await supabase
    .from('meetings')
    .select('id, title, google_calendar_event_id, status')
    .eq('id', params.meetingId)
    .eq('workspace_id', params.workspaceId)
    .single();

  if (fetchError || !meeting) throw new Error('Reunión no encontrada');
  if (meeting.status === 'cancelled') throw new Error('La reunión ya estaba cancelada');

  // Cancel in Google Calendar if we have the event ID and token
  if (meeting.google_calendar_event_id && params.accessToken) {
    try {
      const { cancelGoogleMeet } = await import('@/lib/google/calendar');
      await cancelGoogleMeet({
        calendarEventId: meeting.google_calendar_event_id,
        accessToken: params.accessToken,
        sendCancellationEmails: params.sendNotifications !== false,
      });
    } catch (e) {
      console.warn('Google Calendar cancel failed:', e);
    }
  }

  // Mark as cancelled in DB
  const { error } = await supabase
    .from('meetings')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', params.meetingId);

  if (error) throw new Error(error.message);
  return { cancelled: true, title: meeting.title };
}

// ============================================================
// RESCHEDULE MEETING
// ============================================================

export async function rescheduleMeeting(params: {
  meetingId: string;
  workspaceId: string;
  newStart: string;
  newEnd: string;
  newTitle?: string;
  accessToken?: string;
  notifyAttendees?: boolean;
}) {
  const supabase = await createServerSupabase();

  const { data: meeting, error: fetchError } = await supabase
    .from('meetings')
    .select('id, title, google_calendar_event_id, status')
    .eq('id', params.meetingId)
    .eq('workspace_id', params.workspaceId)
    .single();

  if (fetchError || !meeting) throw new Error('Reunión no encontrada');
  if (meeting.status === 'cancelled') throw new Error('No se puede reprogramar una reunión cancelada');

  let newMeetUrl: string | null = null;

  // Update in Google Calendar
  if (meeting.google_calendar_event_id && params.accessToken) {
    try {
      const { rescheduleGoogleMeet } = await import('@/lib/google/calendar');
      const result = await rescheduleGoogleMeet({
        calendarEventId: meeting.google_calendar_event_id,
        newStartTime: params.newStart,
        newEndTime: params.newEnd,
        newTitle: params.newTitle,
        accessToken: params.accessToken,
        notifyAttendees: params.notifyAttendees !== false,
      });
      newMeetUrl = result.meetUrl;
    } catch (e) {
      console.warn('Google Calendar reschedule failed:', e);
    }
  }

  const { data: updated, error } = await supabase
    .from('meetings')
    .update({
      scheduled_start: params.newStart,
      scheduled_end: params.newEnd,
      ...(params.newTitle ? { title: params.newTitle } : {}),
      ...(newMeetUrl ? { google_meet_url: newMeetUrl } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.meetingId)
    .select()
    .single();

  if (error) throw new Error(error.message);
  return updated;
}
