import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { saveKnowledge } from '@/lib/mcp/knowledge';

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const projectId = req.nextUrl.searchParams.get('projectId');
  if (!projectId) return NextResponse.json({ error: 'projectId requerido' }, { status: 400 });

  const { data, error } = await supabase
    .from('project_knowledge')
    .select('*')
    .eq('project_id', projectId)
    .order('created_at', { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json(data || []);
}

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { projectId, workspaceId, type, title, content } = await req.json();
  if (!projectId || !title || !content) {
    return NextResponse.json({ error: 'projectId, title y content son requeridos' }, { status: 400 });
  }

  const entry = await saveKnowledge({
    projectId,
    workspaceId,
    type: type || 'note',
    title,
    content,
    source: 'manual',
    createdBy: user.id,
  });

  return NextResponse.json(entry);
}
