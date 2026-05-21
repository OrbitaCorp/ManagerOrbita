import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { sendGmail } from '@/lib/google/gmail';

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // provider_token only available from session cookie
  const { data: { session } } = await supabase.auth.getSession();

  const { email, workspaceId } = await req.json();
  if (!email || !workspaceId) return NextResponse.json({ error: 'email y workspaceId requeridos' }, { status: 400 });

  // Verify inviter is a member
  const { data: membership } = await supabase
    .from('workspace_members')
    .select('role')
    .eq('workspace_id', workspaceId)
    .eq('user_id', user.id)
    .single();

  if (!membership) return NextResponse.json({ error: 'No sos miembro de este workspace' }, { status: 403 });

  // Check if the person is already registered in our system
  const { data: existingProfile } = await supabase
    .from('profiles')
    .select('id')
    .ilike('email', email)
    .single();

  if (existingProfile) {
    // Already registered — just add to workspace
    const { error } = await supabase.from('workspace_members').insert({
      workspace_id: workspaceId,
      user_id: existingProfile.id,
      role: 'member',
      invited_by: user.id,
    });

    if (error?.code === '23505') {
      return NextResponse.json({ message: 'Ya es miembro del workspace' });
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ message: 'Miembro agregado al workspace', type: 'added' });
  }

  // Not registered — send invite email
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('name')
    .eq('id', workspaceId)
    .single();

  const { data: inviterProfile } = await supabase
    .from('profiles')
    .select('full_name')
    .eq('id', user.id)
    .single();

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const inviteUrl = `${appUrl}/register?invite=${workspaceId}&email=${encodeURIComponent(email)}`;

  const providerToken = session?.provider_token as string | undefined;
  if (providerToken) {
    try {
      await sendGmail({
        to: email,
        subject: `${inviterProfile?.full_name || 'Tu equipo'} te invita a Orbita Manager`,
        body: `<!DOCTYPE html>
<html>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;max-width:520px;margin:0 auto;background:#0f0f13;color:#e2e8f0;padding:20px">
  <div style="background:#1a1a2e;border:1px solid #2d2d44;border-radius:16px;padding:32px;text-align:center">
    <div style="width:48px;height:48px;background:linear-gradient(135deg,#6366f1,#a855f7);border-radius:12px;margin:0 auto 16px;display:flex;align-items:center;justify-content:center;font-size:24px">🚀</div>
    <h1 style="margin:0 0 8px;font-size:22px;color:#fff">Te invitan a ${workspace?.name || 'Orbita Manager'}</h1>
    <p style="color:#888;margin:0 0 24px;font-size:14px">${inviterProfile?.full_name || 'Tu compañero'} te agrega al equipo en Orbita Manager</p>
    <a href="${inviteUrl}" style="display:inline-block;padding:12px 28px;background:linear-gradient(135deg,#6366f1,#a855f7);color:#fff;text-decoration:none;border-radius:10px;font-weight:600;font-size:15px">Unirme al equipo</a>
    <p style="color:#555;font-size:11px;margin-top:24px">Orbita Manager · AI-Native Project Management</p>
  </div>
</body>
</html>`,
        providerToken,
      });
      return NextResponse.json({ message: 'Invitación enviada por email', type: 'invited' });
    } catch {
      return NextResponse.json({ message: 'No se pudo enviar el email, compartí el link manualmente', inviteUrl, type: 'link' });
    }
  }

  return NextResponse.json({ message: 'Link de invitación generado', inviteUrl, type: 'link' });
}
