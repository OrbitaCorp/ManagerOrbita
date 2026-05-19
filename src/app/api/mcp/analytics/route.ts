import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { detectProjectRisk, detectBurnout, productivityMetrics, generateExecutiveInsights, workloadAnalysis } from '@/lib/mcp/analytics';

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, ...params } = body;

    switch (action) {
      case 'detectRisk': return NextResponse.json(await detectProjectRisk(params));
      case 'detectBurnout': return NextResponse.json(await detectBurnout(params));
      case 'productivityMetrics': return NextResponse.json(await productivityMetrics(params));
      case 'executiveInsights': return NextResponse.json({ insights: await generateExecutiveInsights(params) });
      case 'workloadAnalysis': return NextResponse.json(await workloadAnalysis(params));
      default: return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
