import { google } from 'googleapis';

function getAuth(accessToken: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

export async function createSprintReviewPresentation(params: {
  accessToken: string;
  projectName: string;
  sprintName: string;
  sprintGoal: string;
  completedTasks: number;
  totalTasks: number;
  velocity: number;
  plannedVelocity: number;
  highlights: string[]; // Max 5
  blockers: string[];   // Max 3
  teamName?: string;
  nextSprintGoal?: string;
  folderId?: string;
}): Promise<{ presentationId: string; presentationUrl: string }> {
  const auth = getAuth(params.accessToken);
  const slides = google.slides({ version: 'v1', auth });
  const drive = google.drive({ version: 'v3', auth });

  const completionPct = params.totalTasks > 0
    ? Math.round((params.completedTasks / params.totalTasks) * 100)
    : 0;

  const velocityPct = params.plannedVelocity > 0
    ? Math.round((params.velocity / params.plannedVelocity) * 100)
    : 100;

  // Create blank presentation
  const presentation = await slides.presentations.create({
    requestBody: {
      title: `Sprint Review — ${params.sprintName} — ${params.projectName}`,
    },
  });

  const presentationId = presentation.data.presentationId!;
  const presentationUrl = `https://docs.google.com/presentation/d/${presentationId}/edit`;

  // Move to folder
  if (params.folderId) {
    const driveFile = await drive.files.get({ fileId: presentationId, fields: 'parents' });
    const previousParents = driveFile.data.parents?.join(',') || '';
    await drive.files.update({
      fileId: presentationId,
      addParents: params.folderId,
      removeParents: previousParents,
    });
  }

  // Get the default slide ID (auto-created)
  const pres = await slides.presentations.get({ presentationId });
  const firstSlideId = pres.data.slides?.[0]?.objectId;
  if (!firstSlideId) throw new Error('No slides found in presentation');

  const requests: object[] = [];

  // Helper: generate unique IDs
  const uid = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  // ── SLIDE 1: Title ──
  // Delete existing content from first slide
  const existingElements = pres.data.slides?.[0]?.pageElements || [];
  for (const el of existingElements) {
    if (el.objectId) {
      requests.push({ deleteObject: { objectId: el.objectId } });
    }
  }

  // Title text box
  const titleBoxId = uid('title_box');
  requests.push({
    createShape: {
      objectId: titleBoxId,
      shapeType: 'TEXT_BOX',
      elementProperties: {
        pageObjectId: firstSlideId,
        size: { width: { magnitude: 600, unit: 'PT' }, height: { magnitude: 80, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 100, unit: 'PT' },
      },
    },
  });
  requests.push({
    insertText: { objectId: titleBoxId, text: `Sprint Review\n${params.sprintName}` },
  });
  requests.push({
    updateTextStyle: {
      objectId: titleBoxId,
      style: { fontSize: { magnitude: 36, unit: 'PT' }, bold: true, foregroundColor: { opaqueColor: { rgbColor: { red: 0.39, green: 0.38, blue: 0.85 } } } },
      fields: 'fontSize,bold,foregroundColor',
    },
  });

  // Subtitle
  const subtitleId = uid('subtitle');
  requests.push({
    createShape: {
      objectId: subtitleId,
      shapeType: 'TEXT_BOX',
      elementProperties: {
        pageObjectId: firstSlideId,
        size: { width: { magnitude: 600, unit: 'PT' }, height: { magnitude: 40, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: 50, translateY: 195, unit: 'PT' },
      },
    },
  });
  requests.push({
    insertText: { objectId: subtitleId, text: `${params.projectName}${params.teamName ? ` · ${params.teamName}` : ''} · ${new Date().toLocaleDateString('es-AR')}` },
  });

  // ── SLIDE 2: Métricas ──
  const slide2Id = uid('slide2');
  requests.push({
    createSlide: {
      objectId: slide2Id,
      insertionIndex: 1,
      slideLayoutReference: { predefinedLayout: 'BLANK' },
    },
  });

  const metricsTitle = uid('metrics_title');
  requests.push({
    createShape: {
      objectId: metricsTitle,
      shapeType: 'TEXT_BOX',
      elementProperties: {
        pageObjectId: slide2Id,
        size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 50, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 30, unit: 'PT' },
      },
    },
  });
  requests.push({ insertText: { objectId: metricsTitle, text: '📊 Métricas del Sprint' } });
  requests.push({
    updateTextStyle: {
      objectId: metricsTitle,
      style: { fontSize: { magnitude: 28, unit: 'PT' }, bold: true },
      fields: 'fontSize,bold',
    },
  });

  const metricsBody = uid('metrics_body');
  requests.push({
    createShape: {
      objectId: metricsBody,
      shapeType: 'TEXT_BOX',
      elementProperties: {
        pageObjectId: slide2Id,
        size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 200, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 100, unit: 'PT' },
      },
    },
  });
  requests.push({
    insertText: {
      objectId: metricsBody,
      text: `✅ Tareas completadas: ${params.completedTasks}/${params.totalTasks} (${completionPct}%)\n⚡ Velocidad: ${params.velocity} pts (${velocityPct}% del objetivo)\n🎯 Objetivo del sprint: ${params.sprintGoal}`,
    },
  });
  requests.push({
    updateTextStyle: {
      objectId: metricsBody,
      style: { fontSize: { magnitude: 18, unit: 'PT' } },
      fields: 'fontSize',
    },
  });

  // ── SLIDE 3: Logros ──
  const slide3Id = uid('slide3');
  requests.push({
    createSlide: {
      objectId: slide3Id,
      insertionIndex: 2,
      slideLayoutReference: { predefinedLayout: 'BLANK' },
    },
  });

  const highlightsTitle = uid('hl_title');
  requests.push({
    createShape: {
      objectId: highlightsTitle,
      shapeType: 'TEXT_BOX',
      elementProperties: {
        pageObjectId: slide3Id,
        size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 50, unit: 'PT' } },
        transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 30, unit: 'PT' },
      },
    },
  });
  requests.push({ insertText: { objectId: highlightsTitle, text: '🏆 Logros del Sprint' } });
  requests.push({
    updateTextStyle: {
      objectId: highlightsTitle,
      style: { fontSize: { magnitude: 28, unit: 'PT' }, bold: true },
      fields: 'fontSize,bold',
    },
  });

  if (params.highlights.length > 0) {
    const highlightsBody = uid('hl_body');
    requests.push({
      createShape: {
        objectId: highlightsBody,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slide3Id,
          size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 250, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 100, unit: 'PT' },
        },
      },
    });
    requests.push({
      insertText: {
        objectId: highlightsBody,
        text: params.highlights.slice(0, 5).map(h => `• ${h}`).join('\n'),
      },
    });
    requests.push({
      updateTextStyle: {
        objectId: highlightsBody,
        style: { fontSize: { magnitude: 18, unit: 'PT' } },
        fields: 'fontSize',
      },
    });
  }

  // ── SLIDE 4: Próximo Sprint ──
  if (params.nextSprintGoal) {
    const slide4Id = uid('slide4');
    requests.push({
      createSlide: {
        objectId: slide4Id,
        insertionIndex: 3,
        slideLayoutReference: { predefinedLayout: 'BLANK' },
      },
    });

    const nextTitle = uid('next_title');
    requests.push({
      createShape: {
        objectId: nextTitle,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slide4Id,
          size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 50, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 30, unit: 'PT' },
        },
      },
    });
    requests.push({ insertText: { objectId: nextTitle, text: '🚀 Próximo Sprint' } });
    requests.push({
      updateTextStyle: {
        objectId: nextTitle,
        style: { fontSize: { magnitude: 28, unit: 'PT' }, bold: true },
        fields: 'fontSize,bold',
      },
    });

    const nextBody = uid('next_body');
    requests.push({
      createShape: {
        objectId: nextBody,
        shapeType: 'TEXT_BOX',
        elementProperties: {
          pageObjectId: slide4Id,
          size: { width: { magnitude: 620, unit: 'PT' }, height: { magnitude: 120, unit: 'PT' } },
          transform: { scaleX: 1, scaleY: 1, translateX: 30, translateY: 120, unit: 'PT' },
        },
      },
    });
    requests.push({
      insertText: { objectId: nextBody, text: params.nextSprintGoal },
    });
    requests.push({
      updateTextStyle: {
        objectId: nextBody,
        style: { fontSize: { magnitude: 20, unit: 'PT' } },
        fields: 'fontSize',
      },
    });
  }

  await slides.presentations.batchUpdate({
    presentationId,
    requestBody: { requests },
  });

  return { presentationId, presentationUrl };
}
