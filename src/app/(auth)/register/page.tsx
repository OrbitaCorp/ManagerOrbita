'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Sparkles, Mail, Lock, User, Building2, Chrome } from 'lucide-react';
import { createClientSupabase } from '@/lib/supabase/client';
import { generateSlug } from '@/lib/utils';
import { toast } from 'sonner';

export default function RegisterPage() {
  const router = useRouter();
  const supabase = createClientSupabase();
  const [step, setStep] = useState<1 | 2>(1);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '', password: '', fullName: '', workspaceName: '',
  });

  const handleGoogleLogin = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/api/auth/callback`,
        scopes: [
            'email',
            'profile',
            'https://www.googleapis.com/auth/calendar',
            'https://www.googleapis.com/auth/gmail.send',
            'https://www.googleapis.com/auth/drive.file',
            'https://www.googleapis.com/auth/documents',
            'https://www.googleapis.com/auth/spreadsheets',
            'https://www.googleapis.com/auth/presentations',
            'https://www.googleapis.com/auth/contacts.readonly',
          ].join(' '),
      },
    });
    if (error) toast.error(error.message);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { data: authData, error } = await supabase.auth.signUp({
      email: formData.email,
      password: formData.password,
      options: {
        data: { full_name: formData.fullName },
      },
    });

    if (error) {
      toast.error(error.message);
      setLoading(false);
      return;
    }

    if (authData.user && formData.workspaceName) {
      // Create workspace
      const slug = generateSlug(formData.workspaceName);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const { data: ws } = await (supabase as any).from('workspaces').insert({
        name: formData.workspaceName,
        slug: `${slug}-${Date.now()}`,
        plan: 'free',
      }).select().single();

      if (ws) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (supabase as any).from('workspace_members').insert({
          workspace_id: ws.id,
          user_id: authData.user.id,
          role: 'owner',
        });
      }
    }

    toast.success('¡Cuenta creada! Revisa tu email para confirmar.');
    router.push('/dashboard');
  };

  const update = (key: string, value: string) => setFormData(p => ({ ...p, [key]: value }));

  return (
    <div className="bg-card border border-border rounded-2xl p-8 shadow-2xl">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
          <Sparkles size={20} className="text-white" />
        </div>
        <div>
          <h1 className="text-xl font-bold">Orbita Manager</h1>
          <p className="text-xs text-muted-foreground">AI-Native Project Management</p>
        </div>
      </div>

      <h2 className="text-2xl font-bold mb-1">Crear cuenta gratis</h2>
      <p className="text-muted-foreground text-sm mb-6">Empieza en 2 minutos, no se requiere tarjeta</p>

      <button
        onClick={handleGoogleLogin}
        className="w-full flex items-center justify-center gap-3 px-4 py-2.5 border border-border rounded-lg hover:bg-muted/50 transition-colors text-sm font-medium mb-4"
      >
        <Chrome size={18} className="text-blue-500" />
        Registrarse con Google
      </button>

      <div className="relative mb-4">
        <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
        <div className="relative flex justify-center text-xs text-muted-foreground">
          <span className="bg-card px-2">o con email</span>
        </div>
      </div>

      <form onSubmit={step === 1 ? (e) => { e.preventDefault(); setStep(2); } : handleRegister} className="space-y-4">
        {step === 1 ? (
          <>
            <div>
              <label className="text-sm font-medium block mb-1.5">Nombre completo</label>
              <div className="relative">
                <User size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="text" value={formData.fullName} onChange={e => update('fullName', e.target.value)}
                  placeholder="Juan García" required
                  className="w-full pl-9 pr-4 py-2.5 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1.5">Email</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="email" value={formData.email} onChange={e => update('email', e.target.value)}
                  placeholder="juan@empresa.com" required
                  className="w-full pl-9 pr-4 py-2.5 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1.5">Contraseña</label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="password" value={formData.password} onChange={e => update('password', e.target.value)}
                  placeholder="Mínimo 8 caracteres" required minLength={8}
                  className="w-full pl-9 pr-4 py-2.5 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-medium rounded-lg hover:opacity-90 text-sm">
              Continuar →
            </button>
          </>
        ) : (
          <>
            <div>
              <label className="text-sm font-medium block mb-1.5">Nombre del Workspace</label>
              <div className="relative">
                <Building2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input type="text" value={formData.workspaceName} onChange={e => update('workspaceName', e.target.value)}
                  placeholder="Mi Empresa S.A." required
                  className="w-full pl-9 pr-4 py-2.5 bg-muted/50 border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary" />
              </div>
              <p className="text-xs text-muted-foreground mt-1">Puedes invitar a tu equipo después</p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setStep(1)} className="flex-1 py-2.5 border border-border rounded-lg text-sm hover:bg-muted/50">
                ← Atrás
              </button>
              <button type="submit" disabled={loading} className="flex-1 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 text-white font-medium rounded-lg hover:opacity-90 disabled:opacity-60 text-sm">
                {loading ? 'Creando...' : 'Crear cuenta ✓'}
              </button>
            </div>
          </>
        )}
      </form>

      <p className="text-center text-sm text-muted-foreground mt-6">
        ¿Ya tienes cuenta?{' '}
        <Link href="/login" className="text-indigo-500 hover:underline font-medium">Iniciar sesión</Link>
      </p>
    </div>
  );
}
