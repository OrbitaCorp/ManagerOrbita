import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createMeeting, processMeetingTranscript, summarizeMeeting, generateActionItems, cancelMeeting, rescheduleMeeting } from '@/lib/mcp/meeting';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // provider_token only available from session cookie
    const { data: { session } } = await supabase.auth.getSession();

    const body = await req.json();
    const { action, ...params } = body;

    switch (action) {
      case 'createMeeting':
        return NextResponse.json(await createMeeting({ ...params, organizerId: user.id }));

      case 'processTranscript':
        return NextResponse.json(await processMeetingTranscript(params));

      case 'summarizeMeeting':
        return NextResponse.json({ summary: await summarizeMeeting(params) });

      case 'generateActionItems':
        return NextResponse.json(await generateActionItems(params));

      case 'cancelMeeting':
        return NextResponse.json(await cancelMeeting({
          ...params,
          accessToken: session?.provider_token as string | undefined,
        }));

      case 'rescheduleMeeting':
        return NextResponse.json(await rescheduleMeeting({
          ...params,
          accessToken: session?.provider_token as string | undefined,
        }));

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
