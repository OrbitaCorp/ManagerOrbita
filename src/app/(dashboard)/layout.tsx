import { redirect } from 'next/navigation';
import { createServerSupabase } from '@/lib/supabase/server';
import { Sidebar } from '@/components/layout/sidebar';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabase();
  const { data: { session } } = await supabase.auth.getSession();

  if (!session) redirect('/login');

  const [{ data: profile }, { data: workspaceMember }] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', session.user.id).single(),
    supabase.from('workspace_members')
      .select('*, workspaces(*)')
      .eq('user_id', session.user.id)
      .eq('is_active', true)
      .limit(1)
      .single(),
  ]);

  const workspace = (workspaceMember?.workspaces as Record<string, unknown>) || null;

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <Sidebar
        workspace={workspace as { name: string; slug: string; plan: string } | null}
        user={profile}
      />
      <main className="flex-1 flex flex-col overflow-hidden lg:ml-60 transition-all duration-300">
        <div className="flex-1 overflow-y-auto scrollbar-thin">
          {children}
        </div>
      </main>
    </div>
  );
}
