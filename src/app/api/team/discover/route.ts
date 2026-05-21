import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { getDirectoryContacts } from '@/lib/google/people';

export async function GET(req: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  // provider_token only available from session cookie
  const { data: { session } } = await supabase.auth.getSession();

  const userEmail = user.email || '';
  const domain = userEmail.split('@')[1]?.toLowerCase();
  if (!domain) return NextResponse.json({ contacts: [] });

  // Get current workspace members to exclude them
  const { data: membership } = await supabase
    .from('workspace_members')
    .select('workspace_id')
    .eq('user_id', user.id)
    .limit(1)
    .single();

  const workspaceId = membership?.workspace_id;

  let existingEmails: Set<string> = new Set();
  if (workspaceId) {
    const { data: members } = await supabase
      .from('workspace_members')
      .select('profiles(email)')
      .eq('workspace_id', workspaceId);

    existingEmails = new Set(
      (members || []).map(m => (m.profiles as { email?: string } | null)?.email?.toLowerCase()).filter(Boolean) as string[]
    );
  }

  const providerToken = session?.provider_token as string | undefined;

  // Strategy 1: Google People Directory API (if token available)
  if (providerToken) {
    try {
      const contacts = await getDirectoryContacts({
        accessToken: providerToken,
        query: domain,
        maxResults: 20,
      });

      const filtered = contacts.filter(c => {
        const email = c.email.toLowerCase();
        return email.endsWith(`@${domain}`) && !existingEmails.has(email);
      });

      if (filtered.length > 0) {
        return NextResponse.json({ contacts: filtered, source: 'google_directory' });
      }
    } catch {
      // Fall through to DB-based discovery
    }
  }

  // Strategy 2: Find users in our DB with the same domain (already registered)
  const { data: domainUsers } = await supabase
    .from('profiles')
    .select('id, full_name, email, avatar_url')
    .ilike('email', `%@${domain}`)
    .limit(20);

  const filtered = (domainUsers || []).filter(u => !existingEmails.has(u.email?.toLowerCase() || ''));

  return NextResponse.json({
    contacts: filtered.map(u => ({
      name: u.full_name || u.email?.split('@')[0],
      email: u.email,
      photoUrl: u.avatar_url,
    })),
    source: 'database',
    domain,
  });
}
