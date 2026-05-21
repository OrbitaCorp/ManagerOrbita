import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import { Toaster } from 'sonner';
import { ThemeProvider } from '@/components/shared/theme-provider';
import { QueryProvider } from '@/components/shared/query-provider';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Orbita Manager', template: '%s | Orbita Manager' },
  description: 'Plataforma SaaS AI-native para gestión de equipos y proyectos con Scrum Master virtual',
  manifest: '/manifest.json',
  icons: {
    icon: '/icons/icon-192x192.png',
    apple: '/icons/apple-touch-icon.png',
  },
  authors: [{ name: 'Orbita' }],
  keywords: ['scrum', 'agile', 'project management', 'AI', 'team collaboration'],
  openGraph: {
    type: 'website',
    siteName: 'Orbita Manager',
    title: 'Orbita Manager - AI-Native Project Management',
    description: 'Gestión de equipos y proyectos impulsada por IA',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Orbita',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
  width: 'device-width',
  initialScale: 1,
  minimumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`} suppressHydrationWarning>
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
          <QueryProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                classNames: {
                  toast: 'bg-card border border-border text-card-foreground',
                  title: 'text-foreground',
                  description: 'text-muted-foreground',
                },
              }}
            />
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
