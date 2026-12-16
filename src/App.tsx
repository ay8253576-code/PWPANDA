import { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { StudyLayout } from './components/StudyLayout';
import { Toaster } from './components/Toaster';
import { fetchServerInfo, type ServerInfo } from './lib/api';
import {
  RouterProvider,
  usePathname,
  useRouter,
} from './lib/router';
import { BRAND_LOGO_URL, BRAND_NAME } from './lib/storage';
import { AuthPage } from './pages/AuthPage';
import { BatchDetailPage } from './pages/BatchDetailPage';
import { BatchesPage } from './pages/BatchesPage';
import { ContactPage } from './pages/ContactPage';
import { HistoryPage } from './pages/HistoryPage';
import { MyBatchesPage } from './pages/MyBatchesPage';
import { StudyHomePage } from './pages/StudyHomePage';
import { SubjectChaptersPage } from './pages/SubjectChaptersPage';
import { TopicContentPage } from './pages/TopicContentPage';
import { WeeklySchedulePage } from './pages/WeeklySchedulePage';

function AppRoutes() {
  const pathname = usePathname();
  const router = useRouter();
  const [serverInfo, setServerInfo] = useState<ServerInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchServerInfo().then((info) => {
      if (cancelled || !info) return;
      setServerInfo(info);
      const name = (info.webName || '').trim() || BRAND_NAME;
      const logo = (info.sidebarLogoUrl || '').trim() || BRAND_LOGO_URL;
      document.title = name;
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = logo;
    });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    if (pathname === '/') {
      router.replace('/study/batches');
    }
  }, [pathname, router]);

  if (serverInfo?.maintenanceMode) {
    const name = (serverInfo.webName || '').trim() || BRAND_NAME;
    const logo = (serverInfo.sidebarLogoUrl || '').trim() || BRAND_LOGO_URL;
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
        <div className="w-full max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl border bg-card shadow-sm">
            <img
              src={logo}
              alt={`${name} logo`}
              className="h-full w-full object-contain p-2"
            />
          </div>
          <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/10 text-amber-600">
            <Wrench className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-bold sm:text-3xl">We’ll be back soon</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {name} is currently under maintenance. Please check back shortly.
          </p>
        </div>
      </main>
    );
  }

  if (pathname === '/auth' || pathname === '/auth/') {
    return <AuthPage serverInfo={serverInfo} />;
  }

  if (pathname === '/history' || pathname === '/history/') {
    return <HistoryPage />;
  }

  if (pathname === '/weekly-schedule' || pathname === '/weekly-schedule/') {
    return <WeeklySchedulePage />;
  }

  // Match /study/... and /contact inside StudyLayout (matching pwgbstudy.ai.studio sidebar shell)
  const renderStudyContent = () => {
    const topicMatch = pathname.match(
      /^\/study\/batches\/([^/]+)\/subjects\/([^/]+)\/subject-topics\/([^/]+)\/?$/,
    );
    if (topicMatch) {
      return (
        <TopicContentPage
          batchId={decodeURIComponent(topicMatch[1])}
          subjectId={decodeURIComponent(topicMatch[2])}
          topicId={decodeURIComponent(topicMatch[3])}
        />
      );
    }

    const subjMatch = pathname.match(
      /^\/study\/batches\/([^/]+)\/subjects\/([^/]+)\/?$/,
    );
    if (subjMatch) {
      return (
        <SubjectChaptersPage
          batchId={decodeURIComponent(subjMatch[1])}
          subjectId={decodeURIComponent(subjMatch[2])}
        />
      );
    }

    const batchMatch = pathname.match(/^\/study\/batches\/([^/]+)\/?$/);
    if (batchMatch) {
      return <BatchDetailPage batchId={decodeURIComponent(batchMatch[1])} />;
    }

    if (pathname === '/study/mybatches' || pathname === '/study/mybatches/') {
      return <MyBatchesPage />;
    }

    if (pathname === '/study/batches' || pathname === '/study/batches/') {
      return <BatchesPage />;
    }

    if (pathname === '/contact' || pathname === '/contact/') {
      return <ContactPage serverInfo={serverInfo} />;
    }

    if (pathname === '/study' || pathname === '/study/') {
      return <StudyHomePage />;
    }

    return <BatchesPage />;
  };

  return (
    <StudyLayout serverInfo={serverInfo}>{renderStudyContent()}</StudyLayout>
  );
}

export default function App() {
  return (
    <RouterProvider>
      <Toaster />
      <AppRoutes />
    </RouterProvider>
  );
}
