import { createServerSupabase } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Settings, User, Bell, Cpu, Lock, Globe } from 'lucide-react';

export default async function SettingsPage() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: profile } = await supabase
    .from('profiles')
    .select('*, workspaces(name, slug, settings)')
    .eq('id', user.id)
    .single();

  const workspace = profile?.workspaces as Record<string, unknown> | null;

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Settings size={24} className="text-indigo-400" />
          Configuración
        </h1>
        <p className="text-muted-foreground text-sm mt-1">Gestiona tu cuenta y workspace</p>
      </div>

      {/* Profile */}
      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <User size={16} className="text-indigo-400" />
          <h2 className="font-semibold text-sm">Perfil</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white text-2xl font-bold">
              {(profile?.full_name as string)?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || '?'}
            </div>
            <div>
              <p className="font-semibold">{profile?.full_name as string || 'Sin nombre'}</p>
              <p className="text-sm text-muted-foreground">{user.email}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Nombre completo</label>
              <input
                type="text"
                defaultValue={profile?.full_name as string || ''}
                className="w-full px-3 py-2 text-sm bg-muted border border-border rounded-lg focus:outline-none focus:border-indigo-500 text-foreground"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Email</label>
              <input
                type="email"
                defaultValue={user.email || ''}
                disabled
                className="w-full px-3 py-2 text-sm bg-muted border border-border rounded-lg text-muted-foreground cursor-not-allowed"
              />
            </div>
          </div>
          <button className="px-4 py-2 bg-indigo-500 text-white rounded-lg text-sm hover:bg-indigo-600 transition-colors">
            Guardar cambios
          </button>
        </div>
      </section>

      {/* Workspace */}
      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <Globe size={16} className="text-indigo-400" />
          <h2 className="font-semibold text-sm">Workspace</h2>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Nombre del workspace</label>
              <input
                type="text"
                defaultValue={workspace?.name as string || ''}
                className="w-full px-3 py-2 text-sm bg-muted border border-border rounded-lg focus:outline-none focus:border-indigo-500 text-foreground"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1.5">Slug</label>
              <input
                type="text"
                defaultValue={workspace?.slug as string || ''}
                className="w-full px-3 py-2 text-sm bg-muted border border-border rounded-lg text-muted-foreground"
              />
            </div>
          </div>
        </div>
      </section>

      {/* AI Configuration */}
      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <Cpu size={16} className="text-indigo-400" />
          <h2 className="font-semibold text-sm">Configuración de IA</h2>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">
            Los modelos de IA se configuran mediante variables de entorno. Agrega las API keys en tu archivo .env.local para activar cada proveedor.
          </p>
          <div className="space-y-3">
            {[
              { label: 'Groq (Llama 3.3 70B)', env: 'GROQ_API_KEY', free: true, badge: 'Gratis' },
              { label: 'Google Gemini Flash', env: 'GOOGLE_GENERATIVE_AI_API_KEY', free: true, badge: 'Gratis' },
              { label: 'DeepSeek', env: 'DEEPSEEK_API_KEY', free: false, badge: 'Pago' },
              { label: 'OpenRouter (modelos gratis)', env: 'OPENROUTER_API_KEY', free: true, badge: 'Gratis' },
              { label: 'Mistral', env: 'MISTRAL_API_KEY', free: false, badge: 'Pago' },
              { label: 'Together AI', env: 'TOGETHER_API_KEY', free: false, badge: 'Pago' },
              { label: 'Ollama (local)', env: 'OLLAMA_BASE_URL', free: true, badge: 'Local' },
            ].map(provider => (
              <div key={provider.env} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                <div>
                  <p className="text-sm font-medium">{provider.label}</p>
                  <p className="text-xs text-muted-foreground font-mono">{provider.env}</p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${provider.free ? 'bg-green-500/20 text-green-400' : 'bg-muted text-muted-foreground'}`}>
                  {provider.badge}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Notifications */}
      <section className="bg-card border border-border rounded-xl overflow-hidden">
        <div className="p-4 border-b border-border flex items-center gap-2">
          <Bell size={16} className="text-indigo-400" />
          <h2 className="font-semibold text-sm">Notificaciones</h2>
        </div>
        <div className="p-5 space-y-3">
          {[
            { label: 'Alertas de blockers IA', description: 'Notificar cuando se detecten blockers en el sprint' },
            { label: 'Resumen diario', description: 'Recibir el resumen del Daily Standup generado por IA' },
            { label: 'Alertas de vencimiento', description: 'Notificar 24h antes de que venza una tarea' },
            { label: 'Insights de productividad', description: 'Recibir análisis semanales del equipo' },
          ].map(notif => (
            <div key={notif.label} className="flex items-center justify-between py-2">
              <div>
                <p className="text-sm font-medium">{notif.label}</p>
                <p className="text-xs text-muted-foreground">{notif.description}</p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" defaultChecked className="sr-only peer" />
                <div className="w-9 h-5 bg-muted peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-500"></div>
              </label>
            </div>
          ))}
        </div>
      </section>

      {/* Danger zone */}
      <section className="bg-card border border-red-500/30 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-red-500/30 flex items-center gap-2">
          <Lock size={16} className="text-red-400" />
          <h2 className="font-semibold text-sm text-red-400">Zona de peligro</h2>
        </div>
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Eliminar cuenta</p>
              <p className="text-xs text-muted-foreground">Elimina permanentemente tu cuenta y todos los datos</p>
            </div>
            <button className="px-4 py-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-sm hover:bg-red-500/20 transition-colors">
              Eliminar cuenta
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
