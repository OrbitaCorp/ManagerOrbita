'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useEffect } from 'react';
import {
  LayoutDashboard, FolderKanban, Zap, MessageSquare, BarChart3,
  Video, Settings, Bell, ChevronDown, Plus, Bot, Users,
  Target, Calendar, Sparkles, ChevronRight, LogOut, Moon, Sun, Menu, X
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';
import { createClientSupabase } from '@/lib/supabase/client';
import { useRouter } from 'next/navigation';

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  badge?: string | number;
  children?: NavItem[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/dashboard', icon: <LayoutDashboard size={16} /> },
  { label: 'Proyectos', href: '/projects', icon: <FolderKanban size={16} /> },
  { label: 'Sprints', href: '/sprints', icon: <Zap size={16} /> },
  { label: 'Meetings', href: '/meetings', icon: <Video size={16} /> },
  { label: 'AI Chat', href: '/chat', icon: <Bot size={16} /> },
  { label: 'Analítica', href: '/analytics', icon: <BarChart3 size={16} /> },
  { label: 'Equipo', href: '/team', icon: <Users size={16} /> },
  { label: 'Ajustes', href: '/settings', icon: <Settings size={16} /> },
];

interface SidebarProps {
  workspace?: { name: string; slug: string; plan: string } | null;
  user?: { full_name: string | null; email: string; avatar_url: string | null } | null;
  notificationCount?: number;
}

export function Sidebar({ workspace, user }: SidebarProps) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    let cancelled = false;
    const fetch$ = async () => {
      try {
        const res = await fetch('/api/notifications?count=true');
        if (res.ok && !cancelled) {
          const data = await res.json();
          setUnreadCount(data.count ?? 0);
        }
      } catch { /* ignore */ }
    };
    fetch$();
    const interval = setInterval(fetch$, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []); // mount only — 60s poll is enough for a badge

  const handleSignOut = async () => {
    const supabase = createClientSupabase();
    await supabase.auth.signOut();
    router.push('/login');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Workspace Header */}
      <div className="p-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center flex-shrink-0">
            <Sparkles size={14} className="text-white" />
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {workspace?.name || 'Orbita Manager'}
              </p>
              <p className="text-xs text-white/40 capitalize">
                {workspace?.plan || 'free'} plan
              </p>
            </div>
          )}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="text-white/40 hover:text-white transition-colors ml-auto hidden lg:block"
          >
            <ChevronRight size={14} className={cn('transition-transform', collapsed ? '' : 'rotate-180')} />
          </button>
        </div>
      </div>

      {/* Quick Actions */}
      {!collapsed && (
        <div className="px-3 pt-3">
          <button className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-500/20 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/30 transition-colors text-sm font-medium">
            <Plus size={14} />
            Nueva tarea
          </button>
        </div>
      )}

      {/* Navigation */}
      <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto scrollbar-thin">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-150 text-sm group',
                isActive
                  ? 'bg-white/10 text-white font-medium'
                  : 'text-white/60 hover:text-white hover:bg-white/5'
              )}
            >
              <span className={cn('flex-shrink-0', isActive ? 'text-indigo-400' : 'group-hover:text-indigo-400 transition-colors')}>
                {item.icon}
              </span>
              {!collapsed && (
                <>
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <span className="bg-indigo-500 text-white text-xs rounded-full px-1.5 py-0.5 min-w-[18px] text-center">
                      {item.badge}
                    </span>
                  )}
                </>
              )}
            </Link>
          );
        })}
      </nav>

      {/* AI Status */}
      {!collapsed && (
        <div className="mx-3 mb-3 p-3 rounded-lg bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20">
          <div className="flex items-center gap-2 mb-1">
            <div className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
            <span className="text-xs text-white/70 font-medium">AI Online</span>
          </div>
          <p className="text-xs text-white/40">Groq · Gemini · DeepSeek activos</p>
        </div>
      )}

      {/* User Footer */}
      <div className="p-3 border-t border-white/10">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center flex-shrink-0 text-white text-sm font-medium">
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
            ) : (
              user?.full_name?.[0]?.toUpperCase() || user?.email?.[0]?.toUpperCase() || 'U'
            )}
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="text-sm text-white truncate">{user?.full_name || 'Usuario'}</p>
              <p className="text-xs text-white/40 truncate">{user?.email}</p>
            </div>
          )}
          <div className="flex items-center gap-1">
            <Link
              href="/dashboard"
              className="relative p-1.5 text-white/40 hover:text-white transition-colors rounded-md hover:bg-white/10"
              title="Notificaciones"
            >
              <Bell size={14} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] bg-red-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center px-0.5 leading-none">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Link>
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="p-1.5 text-white/40 hover:text-white transition-colors rounded-md hover:bg-white/10"
            >
              {mounted ? (theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />) : <Moon size={14} />}
            </button>
            <button
              onClick={handleSignOut}
              className="p-1.5 text-white/40 hover:text-red-400 transition-colors rounded-md hover:bg-white/10"
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'sidebar hidden lg:flex flex-col fixed left-0 top-0 h-screen z-40 transition-all duration-300 border-r border-white/10',
          collapsed ? 'w-16' : 'w-60'
        )}
      >
        <SidebarContent />
      </aside>

      {/* Mobile Overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="sidebar relative flex flex-col w-64 h-full shadow-xl">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Mobile Toggle Button */}
      <button
        className="lg:hidden fixed top-4 left-4 z-40 p-2 bg-card border border-border rounded-lg shadow-md"
        onClick={() => setMobileOpen(true)}
      >
        <Menu size={18} />
      </button>
    </>
  );
}
