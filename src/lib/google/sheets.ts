import { google } from 'googleapis';

function getAuth(accessToken: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

export interface SprintMetrics {
  sprintName: string;
  startDate: string;
  endDate: string;
  plannedPoints: number;
  completedPoints: number;
  completedTasks: number;
  totalTasks: number;
  teamSize: number;
}

export interface TaskRow {
  title: string;
  status: string;
  priority: string;
  assignee: string;
  storyPoints: number;
  dueDate?: string;
  createdAt: string;
}

export async function createSprintMetricsSheet(params: {
  accessToken: string;
  projectName: string;
  sprints: SprintMetrics[];
  folderId?: string;
}): Promise<{ sheetId: string; sheetUrl: string }> {
  const auth = getAuth(params.accessToken);
  const sheets = google.sheets({ version: 'v4', auth });
  const drive = google.drive({ version: 'v3', auth });

  // Create spreadsheet
  const spreadsheet = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: `Métricas de Sprints — ${params.projectName}` },
      sheets: [
        { properties: { title: 'Sprints', index: 0 } },
        { properties: { title: 'Velocidad', index: 1 } },
      ],
    },
  });

  const spreadsheetId = spreadsheet.data.spreadsheetId!;
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  // Move to folder if specified
  if (params.folderId) {
    const driveFile = await drive.files.get({ fileId: spreadsheetId, fields: 'parents' });
    const previousParents = driveFile.data.parents?.join(',') || '';
    await drive.files.update({
      fileId: spreadsheetId,
      addParents: params.folderId,
      removeParents: previousParents,
    });
  }

  // Headers for Sprints sheet
  const headers = [
    'Sprint', 'Inicio', 'Fin', 'Pts Planificados', 'Pts Completados',
    'Completado %', 'Tareas Total', 'Tareas Done', 'Team Size', 'Velocidad/Persona',
  ];

  const rows = params.sprints.map(s => {
    const pct = s.plannedPoints > 0 ? Math.round((s.completedPoints / s.plannedPoints) * 100) : 0;
    const perPerson = s.teamSize > 0 ? Math.round(s.completedPoints / s.teamSize) : 0;
    return [
      s.sprintName, s.startDate, s.endDate,
      s.plannedPoints, s.completedPoints, `${pct}%`,
      s.totalTasks, s.completedTasks, s.teamSize, perPerson,
    ];
  });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: 'Sprints!A1',
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [headers, ...rows] },
  });

  // Format header row bold + freeze
  const sprintSheetId = spreadsheet.data.sheets?.[0]?.properties?.sheetId ?? 0;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          repeatCell: {
            range: { sheetId: sprintSheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.24, green: 0.24, blue: 0.43 },
                textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          updateSheetProperties: {
            properties: { sheetId: sprintSheetId, gridProperties: { frozenRowCount: 1 } },
            fields: 'gridProperties.frozenRowCount',
          },
        },
        {
          autoResizeDimensions: {
            dimensions: { sheetId: sprintSheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 10 },
          },
        },
      ],
    },
  });

  // Velocidad sheet — just a summary
  const velocityHeaders = ['Sprint', 'Velocidad (pts completados)'];
  const velocityRows = params.sprints.map(s => [s.sprintName, s.completedPoints]);
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: 'Velocidad!A1',
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [velocityHeaders, ...velocityRows] },
  });

  return { sheetId: spreadsheetId, sheetUrl };
}

export async function exportTasksToSheet(params: {
  accessToken: string;
  projectName: string;
  sprintName: string;
  tasks: TaskRow[];
  folderId?: string;
}): Promise<{ sheetId: string; sheetUrl: string }> {
  const auth = getAuth(params.accessToken);
  const sheets = google.sheets({ version: 'v4', auth });
  const drive = google.drive({ version: 'v3', auth });

  const spreadsheet = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: `Tareas — ${params.sprintName} — ${params.projectName}` },
    },
  });

  const spreadsheetId = spreadsheet.data.spreadsheetId!;
  const sheetUrl = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  if (params.folderId) {
    const driveFile = await drive.files.get({ fileId: spreadsheetId, fields: 'parents' });
    const previousParents = driveFile.data.parents?.join(',') || '';
    await drive.files.update({
      fileId: spreadsheetId,
      addParents: params.folderId,
      removeParents: previousParents,
    });
  }

  const headers = ['Título', 'Estado', 'Prioridad', 'Asignado a', 'Story Points', 'Vencimiento', 'Creado'];
  const rows = params.tasks.map(t => [
    t.title, t.status, t.priority, t.assignee,
    t.storyPoints || '', t.dueDate || '', t.createdAt,
  ]);

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: 'Sheet1!A1',
    valueInputOption: 'USER_ENTERED',
    requestBody: { values: [headers, ...rows] },
  });

  const mainSheetId = spreadsheet.data.sheets?.[0]?.properties?.sheetId ?? 0;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          repeatCell: {
            range: { sheetId: mainSheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.39, green: 0.38, blue: 0.85 },
                textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
        {
          updateSheetProperties: {
            properties: { sheetId: mainSheetId, gridProperties: { frozenRowCount: 1 } },
            fields: 'gridProperties.frozenRowCount',
          },
        },
        {
          autoResizeDimensions: {
            dimensions: { sheetId: mainSheetId, dimension: 'COLUMNS', startIndex: 0, endIndex: 7 },
          },
        },
      ],
    },
  });

  return { sheetId: spreadsheetId, sheetUrl };
}
