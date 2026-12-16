import React, { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  GraduationCap,
  History,
  Layers3,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Link, usePathname, useRouter } from '../lib/router';
import { BRAND_LOGO_URL, BRAND_NAME } from '../lib/storage';
import { logoutApi, type ServerInfo } from '../lib/api';
import { toast } from './Toaster';

type ThemeMode = 'LIGHT' | 'DARK' | 'SYSTEM';

function NavIcon({ name }: { name: string }) {
  if (name === 'study') {
    return <BookOpen className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />;
  }
  if (name === 'batches') {
    return <Sparkles className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />;
  }
  if (name === 'mybatches') {
    return <Layers3 className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />;
  }
  if (name === 'history') {
    return <History className="w-5 h-5 flex-shrink-0 text-[#5a4bda]" />;
  }
  if (name === 'telegram') {
    return (
      <svg
        viewBox="0 0 20 20"
        fill="none"
        className="w-5 h-5 flex-shrink-0"
        aria-hidden="true"
      >
        <path
          d="M16.9 3.25 14.55 16c-.18.9-.68 1.12-1.38.7l-3.58-2.64-1.73 1.66c-.19.19-.35.35-.72.35l.26-3.65 6.64-6c.29-.26-.06-.4-.45-.14l-8.2 5.16-3.53-1.1c-.77-.24-.78-.77.16-1.14L15.82 3.9c.64-.24 1.2.15 1.08-.65Z"
          stroke="#5a4bda"
          strokeWidth="1.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      className="w-5 h-5 flex-shrink-0"
      aria-hidden="true"
    >
      <path
        d="M10 10.25a3.1 3.1 0 1 0 0-6.2 3.1 3.1 0 0 0 0 6.2Z"
        stroke="#5a4bda"
        strokeWidth="1.35"
      />
      <path
        d="M4.3 16.2c.55-2.6 2.55-4.15 5.7-4.15s5.15 1.55 5.7 4.15"
        stroke="#5a4bda"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M3.15 3.6h2.1M14.75 3.6h2.1"
        stroke="#5a4bda"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

interface StudyLayoutProps {
  children: React.ReactNode;
  serverInfo?: ServerInfo | null;
}

export function StudyLayout({ children, serverInfo }: StudyLayoutProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('SYSTEM');
  const [loggingOut, setLoggingOut] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const router = useRouter();

  const sidebarTitle = (serverInfo?.sidebarTitle || '').trim() || BRAND_NAME;
  const sidebarLogoUrl = (serverInfo?.sidebarLogoUrl || '').trim() || BRAND_LOGO_URL;
  const tgChannel = serverInfo?.tg_channel || '/contact';

  useEffect(() => {
    try {
      const saved = localStorage.getItem('USER_THEME');
      if (saved === 'LIGHT' || saved === 'DARK' || saved === 'SYSTEM') {
        setTheme(saved);
      } else {
        localStorage.setItem('USER_THEME', 'SYSTEM');
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = (mode: ThemeMode) => {
      if (mode === 'DARK') {
        root.classList.add('dark');
      } else if (mode === 'LIGHT') {
        root.classList.remove('dark');
      } else {
        root.classList.toggle(
          'dark',
          window.matchMedia('(prefers-color-scheme: dark)').matches,
        );
      }
    };

    apply(theme);
    try {
      localStorage.setItem('USER_THEME', theme);
      localStorage.setItem(
        'theme',
        theme === 'DARK' ? 'dark' : theme === 'LIGHT' ? 'light' : 'system',
      );
    } catch {
      // ignore
    }

    if (theme === 'SYSTEM') {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      const onChange = (e: MediaQueryListEvent) =>
        root.classList.toggle('dark', e.matches);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
  }, [theme]);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  const navItems = [
    { icon: 'study', text: 'Study', href: '/study' },
    { icon: 'batches', text: 'Batches', href: '/study/batches' },
    { icon: 'mybatches', text: 'My Batches', href: '/study/mybatches' },
    { icon: 'history', text: 'History', href: '/history' },
    { icon: 'telegram', text: 'Join Telegram', href: tgChannel },
    { icon: 'contact', text: 'Contact Us', href: '/contact' },
  ];

  const isActive = (href: string) => {
    if (href === '/study') return pathname === '/study' || pathname === '/study/';
    if (href === '/study/batches') {
      return pathname === '/study/batches' || pathname.startsWith('/study/batches/');
    }
    if (href === '/study/mybatches') return pathname === '/study/mybatches';
    return pathname === href;
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logoutApi();
      toast.success('Logged out successfully');
      window.location.href = '/';
    } catch {
      toast.error('Failed to logout');
      setLoggingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-hidden bg-background">
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 xl:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`z-50 w-64 bg-background border-r shadow-md transform transition-transform duration-200 ease-in-out ${
          isMobileMenuOpen
            ? 'fixed top-0 left-0 translate-x-0 h-full'
            : 'fixed top-0 left-0 -translate-x-full h-full'
        } xl:fixed xl:top-0 xl:left-0 xl:translate-x-0 xl:h-screen xl:z-40`}
      >
        <div className="p-4 border-b sticky top-0 bg-background z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg dark:bg-foreground overflow-hidden">
            <img
              src={sidebarLogoUrl}
              alt={`${sidebarTitle} logo`}
              width={40}
              height={40}
              className="w-full h-full object-contain"
            />
          </div>
          <span className="font-semibold">{sidebarTitle}</span>
          <GraduationCap className="w-5 h-5 text-[#5a4bda]" />
        </div>

        <nav className="p-2 space-y-2 overflow-y-auto h-[calc(100vh-5rem)]">
          {navItems.map((item) => {
            const active = isActive(item.href);
            const row = (
              <div
                className={`flex items-center text-foreground gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 ${
                  active
                    ? 'sidebar-active-item bg-foreground/90 !text-background'
                    : 'hover:bg-foreground/20'
                }`}
              >
                <NavIcon name={item.icon} />
                <span>{item.text}</span>
              </div>
            );

            if (/^https?:\/\//i.test(item.href)) {
              return (
                <a
                  key={item.text}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {row}
                </a>
              );
            }

            return (
              <Link key={item.text} href={item.href}>
                {row}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full flex items-center text-foreground gap-3 px-4 py-3 rounded-lg cursor-pointer text-sm transition-colors duration-200 hover:bg-red-500/15 text-red-500 disabled:opacity-50"
          >
            <LogOut className="w-5 h-5 flex-shrink-0" />
            <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
          </button>
        </nav>
      </aside>

      <div className="flex min-w-0 w-full max-w-full flex-1 flex-col xl:ml-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/50 p-2 backdrop-blur divshadow sm:p-4">
          <div className="flex items-center gap-2 rounded-lg bg-background/50 py-2 sm:px-2 md:ml-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground xl:hidden"
              aria-label="Toggle menu"
            >
              <Menu className="h-6 w-6" />
            </button>
            {pathname !== '/study' && pathname !== '/study/' && (
              <button
                type="button"
                onClick={() => router.back()}
                className="flex items-center gap-2"
              >
                <ChevronLeft className="h-5 w-5" />
                Back
              </button>
            )}
          </div>

          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setThemeMenuOpen((prev) => !prev)}
              className="rounded-md p-2 hover:bg-muted"
              aria-label="Theme"
              aria-expanded={themeMenuOpen}
            >
              {theme === 'LIGHT' ? (
                <Sun className="h-5 w-5" />
              ) : (
                <Moon className="h-5 w-5" />
              )}
            </button>

            {themeMenuOpen && (
              <div
                role="menu"
                className="animate-in-menu absolute right-0 mt-2 w-56 overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-md z-50"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTheme('LIGHT');
                    setThemeMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                    theme === 'LIGHT' ? 'bg-accent font-medium' : ''
                  }`}
                >
                  <Sun className="mr-2 h-4 w-4" /> Light
                </button>
                <div className="-mx-1 my-1 h-px bg-muted" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTheme('DARK');
                    setThemeMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                    theme === 'DARK' ? 'bg-accent font-medium' : ''
                  }`}
                >
                  <Moon className="mr-2 h-4 w-4" /> Dark
                </button>
                <div className="-mx-1 my-1 h-px bg-muted" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setTheme('SYSTEM');
                    setThemeMenuOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground ${
                    theme === 'SYSTEM' ? 'bg-accent font-medium' : ''
                  }`}
                >
                  <Monitor className="mr-2 h-4 w-4" /> System
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="min-w-0 w-full max-w-full flex-1 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
