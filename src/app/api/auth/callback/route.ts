import { createServerClient } from '@supabase/ssr';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const ALLOWED_DOMAIN = process.env.ALLOWED_EMAIL_DOMAIN?.toLowerCase() || '';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=auth-failed`);
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        getAll() { return cookieStore.getAll() as any; },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        setAll(cookiesToSet: any[]) {
          try { cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)); } catch {}
        },
      },
    }
  );

  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(`${origin}/login?error=auth-failed`);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return NextResponse.redirect(`${origin}/login?error=auth-failed`);

  // ── Domain restriction ──
  if (ALLOWED_DOMAIN) {
    const userDomain = user.email.split('@')[1]?.toLowerCase();
    if (userDomain !== ALLOWED_DOMAIN) {
      // Sign out and delete the user if they just registered
      await supabase.auth.signOut();

      // Delete from auth if this was their first login (no profile yet)
      const { createServerSupabase } = await import('@/lib/supabase/server');
      const adminSb = await createServerSupabase();
      const { data: profile } = await adminSb
        .from('profiles')
        .select('id')
        .eq('id', user.id)
        .single();

      if (profile) {
        // Profile exists but wrong domain — just sign them out
      } else {
        // New user with wrong domain — remove completely
        await adminSb.auth.admin.deleteUser(user.id);
      }

      return NextResponse.redirect(
        `${origin}/login?error=domain-not-allowed&domain=${encodeURIComponent(ALLOWED_DOMAIN)}`
      );
    }
  }

  // ── Auto-join workspace by domain ──
  const domain = user.email.split('@')[1]?.toLowerCase();
  if (domain) {
    const { createServerSupabase } = await import('@/lib/supabase/server');
    const adminSb = await createServerSupabase();

    const { data: existingMembership } = await adminSb
      .from('workspace_members')
      .select('workspace_id')
      .eq('user_id', user.id)
      .limit(1)
      .single();

    if (!existingMembership) {
      const { data: workspace } = await adminSb
        .from('workspaces')
        .select('id')
        .eq('google_workspace_domain', domain)
        .eq('is_active', true)
        .limit(1)
        .single();

      if (workspace) {
        await adminSb.from('workspace_members').insert({
          workspace_id: workspace.id,
          user_id: user.id,
          role: 'member',
        });
      }
    }
  }

  return NextResponse.redirect(`${origin}/dashboard`);
}
