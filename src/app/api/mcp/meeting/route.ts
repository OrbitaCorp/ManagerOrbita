import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createMeeting, processMeetingTranscript, summarizeMeeting, generateActionItems } from '@/lib/mcp/meeting';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, ...params } = body;

    switch (action) {
      case 'createMeeting':
        return NextResponse.json(await createMeeting({ ...params, organizerId: session.user.id }));

      case 'processTranscript':
        return NextResponse.json(await processMeetingTranscript(params));

      case 'summarizeMeeting':
        return NextResponse.json({ summary: await summarizeMeeting(params) });

      case 'generateActionItems':
        return NextResponse.json(await generateActionItems(params));

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
