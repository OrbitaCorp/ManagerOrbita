import { google } from 'googleapis';

function getAuth(accessToken: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

export interface DocSection {
  heading?: string;
  body: string;
  isBulletList?: boolean;
  items?: string[];
}

export async function createGoogleDoc(params: {
  accessToken: string;
  title: string;
  sections: DocSection[];
  folderId?: string;
}): Promise<{ docId: string; docUrl: string }> {
  const auth = getAuth(params.accessToken);
  const docs = google.docs({ version: 'v1', auth });
  const drive = google.drive({ version: 'v3', auth });

  // Create empty doc
  const doc = await docs.documents.create({
    requestBody: { title: params.title },
  });
  const docId = doc.data.documentId!;

  // Move to folder if specified
  if (params.folderId) {
    const driveFile = await drive.files.get({ fileId: docId, fields: 'parents' });
    const previousParents = driveFile.data.parents?.join(',') || '';
    await drive.files.update({
      fileId: docId,
      addParents: params.folderId,
      removeParents: previousParents,
      fields: 'id, parents',
    });
  }

  // Build batch update requests to populate content
  const requests: object[] = [];
  let insertIndex = 1; // Google Docs starts at index 1

  for (const section of params.sections) {
    if (section.heading) {
      const headingText = section.heading + '\n';
      requests.push({
        insertText: { location: { index: insertIndex }, text: headingText },
      });
      requests.push({
        updateParagraphStyle: {
          range: { startIndex: insertIndex, endIndex: insertIndex + headingText.length - 1 },
          paragraphStyle: { namedStyleType: 'HEADING_1' },
          fields: 'namedStyleType',
        },
      });
      insertIndex += headingText.length;
    }

    if (section.isBulletList && section.items && section.items.length > 0) {
      for (const item of section.items) {
        const itemText = item + '\n';
        requests.push({
          insertText: { location: { index: insertIndex }, text: itemText },
        });
        requests.push({
          createParagraphBullets: {
            range: { startIndex: insertIndex, endIndex: insertIndex + itemText.length - 1 },
            bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE',
          },
        });
        insertIndex += itemText.length;
      }
    } else if (section.body) {
      const bodyText = section.body + '\n';
      requests.push({
        insertText: { location: { index: insertIndex }, text: bodyText },
      });
      insertIndex += bodyText.length;
    }

    // Add spacing between sections
    requests.push({
      insertText: { location: { index: insertIndex }, text: '\n' },
    });
    insertIndex += 1;
  }

  if (requests.length > 0) {
    await docs.documents.batchUpdate({
      documentId: docId,
      requestBody: { requests },
    });
  }

  return {
    docId,
    docUrl: `https://docs.google.com/document/d/${docId}/edit`,
  };
}

export async function createRetrospectiveDoc(params: {
  accessToken: string;
  projectName: string;
  sprintName: string;
  content: string; // markdown-like content from AI
  wellDone: string[];
  toImprove: string[];
  actionItems: string[];
  folderId?: string;
}): Promise<{ docId: string; docUrl: string }> {
  const sections: DocSection[] = [
    {
      heading: `Retrospectiva — ${params.projectName}`,
      body: '',
    },
    {
      heading: `Sprint: ${params.sprintName}`,
      body: `Fecha: ${new Date().toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`,
    },
    {
      heading: '✅ ¿Qué salió bien?',
      body: '',
      isBulletList: true,
      items: params.wellDone.length > 0 ? params.wellDone : ['Sin elementos registrados'],
    },
    {
      heading: '🔧 ¿Qué podemos mejorar?',
      body: '',
      isBulletList: true,
      items: params.toImprove.length > 0 ? params.toImprove : ['Sin elementos registrados'],
    },
    {
      heading: '📋 Action Items',
      body: '',
      isBulletList: true,
      items: params.actionItems.length > 0 ? params.actionItems : ['Sin action items'],
    },
    {
      heading: 'Resumen',
      body: params.content.slice(0, 2000),
    },
  ];

  return createGoogleDoc({
    accessToken: params.accessToken,
    title: `Retro — ${params.sprintName} — ${params.projectName}`,
    sections,
    folderId: params.folderId,
  });
}

export async function createWeeklyReportDoc(params: {
  accessToken: string;
  projectName: string;
  sprintName: string;
  completedTasks: number;
  totalTasks: number;
  velocity: number;
  highlights: string[];
  risks: string[];
  nextWeekGoals: string[];
  folderId?: string;
}): Promise<{ docId: string; docUrl: string }> {
  const completionPct = params.totalTasks > 0
    ? Math.round((params.completedTasks / params.totalTasks) * 100)
    : 0;

  const sections: DocSection[] = [
    {
      heading: `Reporte Semanal — ${params.projectName}`,
      body: `Sprint: ${params.sprintName}\nFecha: ${new Date().toLocaleDateString('es-AR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`,
    },
    {
      heading: '📊 Métricas del Sprint',
      body: `Tareas completadas: ${params.completedTasks}/${params.totalTasks} (${completionPct}%)\nVelocidad: ${params.velocity} story points`,
    },
    {
      heading: '🏆 Logros destacados',
      body: '',
      isBulletList: true,
      items: params.highlights.length > 0 ? params.highlights : ['Sin logros registrados'],
    },
    {
      heading: '⚠️ Riesgos detectados',
      body: '',
      isBulletList: true,
      items: params.risks.length > 0 ? params.risks : ['Sin riesgos detectados'],
    },
    {
      heading: '🎯 Objetivos próxima semana',
      body: '',
      isBulletList: true,
      items: params.nextWeekGoals.length > 0 ? params.nextWeekGoals : ['Por definir en planning'],
    },
  ];

  return createGoogleDoc({
    accessToken: params.accessToken,
    title: `Reporte Semanal — ${params.sprintName} — ${params.projectName}`,
    sections,
    folderId: params.folderId,
  });
}
