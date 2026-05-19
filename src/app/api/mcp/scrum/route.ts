import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { createSprint, createTask, assignTask, moveTask, calculateVelocity, generateRetrospective, generateDailySummary, detectBlockers } from '@/lib/mcp/scrum';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, ...params } = body;

    switch (action) {
      case 'createSprint':
        return NextResponse.json(await createSprint({ ...params, createdBy: session.user.id }));

      case 'createTask':
        return NextResponse.json({ task: await createTask({ ...params, createdBy: session.user.id }) });

      case 'assignTask':
        return NextResponse.json(await assignTask(params));

      case 'moveTask':
        return NextResponse.json(await moveTask(params));

      case 'calculateVelocity':
        return NextResponse.json(await calculateVelocity(params));

      case 'generateRetrospective':
        return NextResponse.json(await generateRetrospective(params));

      case 'generateDailySummary':
        return NextResponse.json(await generateDailySummary(params));

      case 'detectBlockers':
        return NextResponse.json(await detectBlockers(params));

      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
