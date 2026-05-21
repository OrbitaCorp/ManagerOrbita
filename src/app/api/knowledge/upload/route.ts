import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { saveKnowledge } from '@/lib/mcp/knowledge';

async function extractText(buffer: Buffer, mimeType: string, fileName: string): Promise<string> {
  // Plain text files
  if (mimeType.startsWith('text/') || fileName.endsWith('.md') || fileName.endsWith('.txt')) {
    return buffer.toString('utf-8');
  }

  // DOCX
  if (mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || fileName.endsWith('.docx')) {
    const mammoth = (await import('mammoth')).default;
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }

  // PDF
  if (mimeType === 'application/pdf' || fileName.endsWith('.pdf')) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const pdfParseModule = await import('pdf-parse') as any;
    const pdfParse = pdfParseModule.default ?? pdfParseModule;
    const data = await pdfParse(buffer);
    return data.text;
  }

  // Unsupported - return a notice
  return `[Archivo: ${fileName}]\nFormato no soportado para extracción de texto automática. Agregá una nota manual con el contenido relevante.`;
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get('file') as File | null;
  const projectId = formData.get('projectId') as string;
  const workspaceId = formData.get('workspaceId') as string;
  const customTitle = formData.get('title') as string | null;

  if (!file || !projectId || !workspaceId) {
    return NextResponse.json({ error: 'file, projectId y workspaceId son requeridos' }, { status: 400 });
  }

  // Size limit: 10 MB
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: 'El archivo no puede superar 10 MB' }, { status: 400 });
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // Extract text content
  let content = '';
  try {
    content = await extractText(buffer, file.type, file.name);
  } catch (e) {
    content = `[Archivo: ${file.name}]\nNo se pudo extraer el texto: ${e instanceof Error ? e.message : 'Error desconocido'}`;
  }

  // Upload file to Supabase Storage
  let fileUrl: string | undefined;
  try {
    const filePath = `${workspaceId}/${projectId}/${Date.now()}_${file.name}`;
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('project-files')
      .upload(filePath, buffer, { contentType: file.type, upsert: false });

    if (!uploadError && uploadData) {
      const { data: urlData } = supabase.storage.from('project-files').getPublicUrl(uploadData.path);
      fileUrl = urlData?.publicUrl;
    }
  } catch {
    // Storage upload failed — still save the extracted text
  }

  const entry = await saveKnowledge({
    projectId,
    workspaceId,
    type: 'document',
    title: customTitle || file.name,
    content: content.trim() || `[Archivo subido: ${file.name}]`,
    source: 'upload',
    fileUrl,
    fileName: file.name,
    createdBy: user.id,
  });

  return NextResponse.json(entry);
}
