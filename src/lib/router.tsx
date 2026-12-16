import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

interface RouterContextValue {
  pathname: string;
  search: string;
  searchParams: URLSearchParams;
  push: (url: string) => void;
  replace: (url: string) => void;
  back: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function normalizePath(url: string): string {
  if (!url.startsWith('/')) return `/${url}`;
  return url;
}

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState(() => ({
    pathname: window.location.pathname,
    search: window.location.search,
  }));

  useEffect(() => {
    const onPopState = () => {
      setLoc({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const push = useCallback((url: string) => {
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    const target = normalizePath(url);
    // Proxied Next.js player/key routes must do a full document load
    if (
      target.startsWith('/watch') ||
      target.startsWith('/live') ||
      target.startsWith('/key-generate') ||
      target.startsWith('/verify') ||
      target.startsWith('/practice-v2')
    ) {
      window.location.assign(target);
      return;
    }
    window.history.pushState({}, '', target);
    setLoc({
      pathname: window.location.pathname,
      search: window.location.search,
    });
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const replace = useCallback((url: string) => {
    const target = normalizePath(url);
    if (
      target.startsWith('/watch') ||
      target.startsWith('/live') ||
      target.startsWith('/key-generate') ||
      target.startsWith('/verify') ||
      target.startsWith('/practice-v2')
    ) {
      window.location.replace(target);
      return;
    }
    window.history.replaceState({}, '', target);
    setLoc({
      pathname: window.location.pathname,
      search: window.location.search,
    });
  }, []);

  const back = useCallback(() => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      push('/study/batches');
    }
  }, [push]);

  const searchParams = useMemo(() => new URLSearchParams(loc.search), [loc.search]);

  const value = useMemo<RouterContextValue>(
    () => ({
      pathname: loc.pathname,
      search: loc.search,
      searchParams,
      push,
      replace,
      back,
    }),
    [loc.pathname, loc.search, searchParams, push, replace, back],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter() {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useRouter must be used within RouterProvider');
  return {
    push: ctx.push,
    replace: ctx.replace,
    back: ctx.back,
  };
}

export function usePathname(): string {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('usePathname must be used within RouterProvider');
  return ctx.pathname;
}

export function useSearchParams(): URLSearchParams {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error('useSearchParams must be used within RouterProvider');
  return ctx.searchParams;
}

export function Link({
  href,
  children,
  className,
  onClick,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const router = useRouter();
  const isExternal = /^https?:\/\//i.test(href);

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e);
    if (e.defaultPrevented) return;
    if (isExternal || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    router.push(href);
  };

  return (
    <a
      href={href}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
      className={className}
      onClick={handleClick}
      {...props}
    >
      {children}
    </a>
  );
}
