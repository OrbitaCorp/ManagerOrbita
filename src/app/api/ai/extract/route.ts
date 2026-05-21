import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const formData = await req.formData();
    const file = formData.get('file') as File | null;
    if (!file) return NextResponse.json({ error: 'No file provided' }, { status: 400 });

    if (file.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: 'Archivo demasiado grande (máx 15MB)' }, { status: 400 });
    }

    const ext = file.name.split('.').pop()?.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    let text = '';

    if (ext === 'docx' || ext === 'doc') {
      const mammoth = await import('mammoth');
      const result = await mammoth.extractRawText({ buffer });
      text = result.value;
    } else if (ext === 'pdf') {
      const pdfParseModule = await import('pdf-parse') as unknown as { default?: (b: Buffer) => Promise<{ text: string }> };
      const pdfParse = pdfParseModule.default ?? (pdfParseModule as unknown as (b: Buffer) => Promise<{ text: string }>);
      const data = await pdfParse(buffer);
      text = data.text;
    } else {
      text = buffer.toString('utf-8');
    }

    return NextResponse.json({ text: text.slice(0, 60000), fileName: file.name });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Error al extraer texto';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
