// ============================================================
// GOOGLE CALENDAR + MEET INTEGRATION
// ============================================================

import { google } from 'googleapis';

function getOAuth2Client(accessToken: string, refreshToken?: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
  auth.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  return auth;
}

export async function createGoogleMeet(params: {
  title: string;
  startTime: string;
  endTime: string;
  attendeeEmails?: string[];
  organizerId: string;
  description?: string;
  accessToken?: string;
  refreshToken?: string;
}) {
  if (!params.accessToken) {
    // Return a placeholder if no token (OAuth not configured)
    return {
      meetUrl: `https://meet.google.com/orbita-${Math.random().toString(36).slice(2, 10)}`,
      calendarEventId: `fake-event-${Date.now()}`,
      calendarLink: null,
    };
  }

  const auth = getOAuth2Client(params.accessToken, params.refreshToken);
  const calendar = google.calendar({ version: 'v3', auth });

  const event = {
    summary: params.title,
    description: params.description,
    start: { dateTime: params.startTime, timeZone: 'UTC' },
    end: { dateTime: params.endTime, timeZone: 'UTC' },
    attendees: params.attendeeEmails?.map(email => ({ email })),
    conferenceData: {
      createRequest: {
        requestId: `orbita-${Date.now()}`,
        conferenceSolutionKey: { type: 'hangoutsMeet' },
      },
    },
  };

  const response = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: event,
    conferenceDataVersion: 1,
    sendUpdates: 'all',
  });

  const createdEvent = response.data;
  const meetUrl = createdEvent.conferenceData?.entryPoints?.find(
    (ep) => ep.entryPointType === 'video'
  )?.uri;

  return {
    meetUrl: meetUrl || null,
    calendarEventId: createdEvent.id,
    calendarLink: createdEvent.htmlLink,
  };
}

export async function cancelGoogleMeet(params: {
  calendarEventId: string;
  accessToken: string;
  sendCancellationEmails?: boolean;
}): Promise<void> {
  const auth = getOAuth2Client(params.accessToken);
  const calendar = google.calendar({ version: 'v3', auth });

  await calendar.events.delete({
    calendarId: 'primary',
    eventId: params.calendarEventId,
    sendUpdates: params.sendCancellationEmails !== false ? 'all' : 'none',
  });
}

export async function rescheduleGoogleMeet(params: {
  calendarEventId: string;
  newStartTime: string;
  newEndTime: string;
  accessToken: string;
  newTitle?: string;
  notifyAttendees?: boolean;
}): Promise<{ meetUrl: string | null; calendarLink: string | null }> {
  const auth = getOAuth2Client(params.accessToken);
  const calendar = google.calendar({ version: 'v3', auth });

  // Get the existing event to preserve attendees, description, conference data
  const existing = await calendar.events.get({
    calendarId: 'primary',
    eventId: params.calendarEventId,
  });

  const updatedEvent = await calendar.events.patch({
    calendarId: 'primary',
    eventId: params.calendarEventId,
    sendUpdates: params.notifyAttendees !== false ? 'all' : 'none',
    requestBody: {
      ...(params.newTitle ? { summary: params.newTitle } : {}),
      start: { dateTime: params.newStartTime, timeZone: existing.data.start?.timeZone || 'UTC' },
      end: { dateTime: params.newEndTime, timeZone: existing.data.end?.timeZone || 'UTC' },
    },
  });

  const meetUrl = updatedEvent.data.conferenceData?.entryPoints?.find(
    ep => ep.entryPointType === 'video'
  )?.uri || null;

  return {
    meetUrl,
    calendarLink: updatedEvent.data.htmlLink || null,
  };
}

export async function getUserCalendarEvents(params: {
  accessToken: string;
  refreshToken?: string;
  timeMin?: string;
  timeMax?: string;
}) {
  const auth = getOAuth2Client(params.accessToken, params.refreshToken);
  const calendar = google.calendar({ version: 'v3', auth });

  const timeMin = params.timeMin || new Date().toISOString();
  const timeMax = params.timeMax || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const response = await calendar.events.list({
    calendarId: 'primary',
    timeMin,
    timeMax,
    singleEvents: true,
    orderBy: 'startTime',
    maxResults: 20,
  });

  return response.data.items || [];
}
