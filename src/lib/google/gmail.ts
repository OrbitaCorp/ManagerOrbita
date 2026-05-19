import { google } from 'googleapis';

export async function sendGmail(params: {
  to: string | string[];
  subject: string;
  body: string;
  providerToken: string;
  cc?: string;
}) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
  );
  oauth2Client.setCredentials({ access_token: params.providerToken });

  const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
  const toAddresses = Array.isArray(params.to) ? params.to.join(', ') : params.to;

  const messageParts = [
    `To: ${toAddresses}`,
    `Subject: =?UTF-8?B?${Buffer.from(params.subject).toString('base64')}?=`,
    ...(params.cc ? [`Cc: ${params.cc}`] : []),
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(params.body).toString('base64'),
  ];

  const raw = Buffer.from(messageParts.join('\r\n')).toString('base64url');

  await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw },
  });
}

export function buildWeeklyReportHtml(data: {
  projectName: string;
  sprintName: string;
  completedTasks: number;
  totalTasks: number;
  velocity: number;
  risks: string[];
  teamName?: string;
}): string {
  const completionPct = data.totalTasks > 0 ? Math.round((data.completedTasks / data.totalTasks) * 100) : 0;
  return `<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:600px;margin:0 auto;background:#0f0f13;color:#e2e8f0;padding:20px">
  <div style="background:#1a1a2e;border:1px solid #2d2d44;border-radius:16px;padding:32px">
    <div style="display:flex;align-items:center;gap:12px;margin-bottom:24px">
      <div style="width:40px;height:40px;background:linear-gradient(135deg,#6366f1,#a855f7);border-radius:10px;display:flex;align-items:center;justify-content:center;font-size:20px">🚀</div>
      <div>
        <h1 style="margin:0;font-size:18px;color:#fff">Reporte Semanal — ${data.projectName}</h1>
        <p style="margin:0;font-size:12px;color:#888">${data.sprintName}</p>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;margin-bottom:24px">
      <div style="background:#0f0f1a;border:1px solid #2d2d44;border-radius:12px;padding:16px;text-align:center">
        <p style="margin:0;font-size:24px;font-weight:700;color:#6366f1">${data.completedTasks}/${data.totalTasks}</p>
        <p style="margin:4px 0 0;font-size:11px;color:#888">Tareas</p>
      </div>
      <div style="background:#0f0f1a;border:1px solid #2d2d44;border-radius:12px;padding:16px;text-align:center">
        <p style="margin:0;font-size:24px;font-weight:700;color:#10b981">${completionPct}%</p>
        <p style="margin:4px 0 0;font-size:11px;color:#888">Completado</p>
      </div>
      <div style="background:#0f0f1a;border:1px solid #2d2d44;border-radius:12px;padding:16px;text-align:center">
        <p style="margin:0;font-size:24px;font-weight:700;color:#a855f7">${data.velocity}</p>
        <p style="margin:4px 0 0;font-size:11px;color:#888">Story pts</p>
      </div>
    </div>

    ${data.risks.length > 0 ? `
    <div style="background:#2d1515;border:1px solid #ef4444;border-radius:12px;padding:16px;margin-bottom:16px">
      <p style="margin:0 0 8px;font-weight:600;color:#f87171">⚠️ Riesgos detectados</p>
      <ul style="margin:0;padding-left:16px;color:#fca5a5">
        ${data.risks.map(r => `<li style="margin-bottom:4px">${r}</li>`).join('')}
      </ul>
    </div>` : ''}

    <p style="color:#555;font-size:11px;text-align:center;margin:16px 0 0">
      Generado automáticamente por Orbi IA · Orbita Manager
    </p>
  </div>
</body>
</html>`;
}
