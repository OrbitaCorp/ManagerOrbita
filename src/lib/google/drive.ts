import { google } from 'googleapis';

function getAuth(accessToken: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  auth.setCredentials({ access_token: accessToken });
  return auth;
}

const ORBITA_FOLDER_NAME = 'Orbita Manager';

async function getOrCreateOrbitaFolder(drive: ReturnType<typeof google.drive>, workspaceName: string): Promise<string> {
  // Check if root Orbita folder exists
  const rootSearch = await drive.files.list({
    q: `name='${ORBITA_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive',
  });

  let rootFolderId = rootSearch.data.files?.[0]?.id;

  if (!rootFolderId) {
    const rootFolder = await drive.files.create({
      requestBody: {
        name: ORBITA_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      },
      fields: 'id',
    });
    rootFolderId = rootFolder.data.id!;
  }

  // Check if workspace subfolder exists
  const wsSearch = await drive.files.list({
    q: `name='${workspaceName}' and mimeType='application/vnd.google-apps.folder' and '${rootFolderId}' in parents and trashed=false`,
    fields: 'files(id)',
    spaces: 'drive',
  });

  let wsFolderId = wsSearch.data.files?.[0]?.id;

  if (!wsFolderId) {
    const wsFolder = await drive.files.create({
      requestBody: {
        name: workspaceName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [rootFolderId],
      },
      fields: 'id',
    });
    wsFolderId = wsFolder.data.id!;
  }

  return wsFolderId;
}

export async function saveTextToDrive(params: {
  accessToken: string;
  fileName: string;
  content: string;
  mimeType?: string; // defaults to plain text
  workspaceName?: string;
  subfolder?: string; // e.g. 'Sprints', 'Reuniones', 'Reportes'
}): Promise<{ fileId: string; webViewLink: string }> {
  const auth = getAuth(params.accessToken);
  const drive = google.drive({ version: 'v3', auth });

  const parentFolderId = await getOrCreateOrbitaFolder(drive, params.workspaceName || 'Mi Workspace');

  let subFolderId = parentFolderId;
  if (params.subfolder) {
    const subSearch = await drive.files.list({
      q: `name='${params.subfolder}' and mimeType='application/vnd.google-apps.folder' and '${parentFolderId}' in parents and trashed=false`,
      fields: 'files(id)',
      spaces: 'drive',
    });
    if (subSearch.data.files?.[0]?.id) {
      subFolderId = subSearch.data.files[0].id;
    } else {
      const sub = await drive.files.create({
        requestBody: {
          name: params.subfolder,
          mimeType: 'application/vnd.google-apps.folder',
          parents: [parentFolderId],
        },
        fields: 'id',
      });
      subFolderId = sub.data.id!;
    }
  }

  const { Readable } = await import('stream');
  const stream = Readable.from([Buffer.from(params.content, 'utf-8')]);

  const file = await drive.files.create({
    requestBody: {
      name: params.fileName,
      parents: [subFolderId],
      mimeType: params.mimeType || 'text/plain',
    },
    media: {
      mimeType: params.mimeType || 'text/plain',
      body: stream,
    },
    fields: 'id,webViewLink',
  });

  return {
    fileId: file.data.id!,
    webViewLink: file.data.webViewLink!,
  };
}

export async function listOrbitaFiles(params: {
  accessToken: string;
  workspaceName?: string;
  subfolder?: string;
  maxResults?: number;
}): Promise<Array<{ id: string; name: string; webViewLink: string; modifiedTime: string; mimeType: string }>> {
  const auth = getAuth(params.accessToken);
  const drive = google.drive({ version: 'v3', auth });

  // Simple search for files created by the app
  const query = params.subfolder
    ? `name contains '${params.subfolder}' and trashed=false`
    : `'${ORBITA_FOLDER_NAME}' in name and trashed=false`;

  const response = await drive.files.list({
    q: query,
    fields: 'files(id,name,webViewLink,modifiedTime,mimeType)',
    orderBy: 'modifiedTime desc',
    pageSize: params.maxResults || 10,
  });

  return (response.data.files || []).map(f => ({
    id: f.id!,
    name: f.name!,
    webViewLink: f.webViewLink!,
    modifiedTime: f.modifiedTime!,
    mimeType: f.mimeType!,
  }));
}
