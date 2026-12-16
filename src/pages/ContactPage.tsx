import {
  BookOpen,
  MessageSquare,
  Rocket,
  Send,
  Shield,
  UserRound,
} from 'lucide-react';
import type { ServerInfo } from '../lib/api';
import { Link } from '../lib/router';
import { BRAND_LOGO_URL, BRAND_NAME } from '../lib/storage';

export function ContactPage({ serverInfo }: { serverInfo?: ServerInfo | null }) {
  const brandName = (serverInfo?.webName || '').trim() || BRAND_NAME;
  const sidebarTitle = (serverInfo?.sidebarTitle || '').trim() || brandName;
  const logoUrl = (serverInfo?.sidebarLogoUrl || '').trim() || BRAND_LOGO_URL;
  const tgChannel = serverInfo?.tg_channel || '';
  const tgUsername = serverInfo?.tg_username || '';
  const tgBot = serverInfo?.tg_bot || '';
  const directLogin = serverInfo?.isDirectLoginOpen ?? true;

  const ownerLink = tgUsername
    ? tgUsername.startsWith('http')
      ? tgUsername
      : `https://t.me/${tgUsername.replace(/^@/, '')}`
    : '#';

  const botLink = tgBot
    ? tgBot.startsWith('http')
      ? tgBot
      : `https://t.me/${tgBot.replace(/^@/, '')}`
    : '#';

  const channelLink = tgChannel
    ? tgChannel.startsWith('http')
      ? tgChannel
      : `https://t.me/${tgChannel.replace(/^@/, '')}`
    : '#';

  return (
    <div className="container mx-auto px-4 py-6 max-w-[1400px]">
      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl font-semibold">About {brandName}</h2>
            <p className="text-muted-foreground">
              Your study companion for live classes, schedules, and resources —
              designed to be fast, clean, and distraction-free.
            </p>
          </div>
          {logoUrl && (
            <img
              src={logoUrl}
              alt={sidebarTitle || brandName}
              className="w-10 h-10 rounded-md border object-contain"
            />
          )}
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Secure
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Reliable
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Responsive
          </span>
        </div>
      </div>

      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <Send className="w-4 h-4" />
              <h3 className="font-medium">Official Telegram Channel</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Get the latest updates and announcements.
            </p>
            <a
              href={channelLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium bg-primary text-primary-foreground hover:bg-primary/90 h-10 px-4 py-2 transition-colors w-full md:w-auto ${
                !tgChannel ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              Join Channel
            </a>
            {!tgChannel && (
              <p className="text-xs text-muted-foreground mt-2">
                Channel not available
              </p>
            )}
          </div>

          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <UserRound className="w-4 h-4" />
              <h3 className="font-medium">Contact Owner</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              For queries, collaborations, or support.
            </p>
            <a
              href={ownerLink}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium bg-secondary text-secondary-foreground hover:bg-secondary/80 h-10 px-4 py-2 transition-colors w-full md:w-auto ${
                !tgUsername ? 'pointer-events-none opacity-50' : ''
              }`}
            >
              Message on Telegram
            </a>
            {!tgUsername && (
              <p className="text-xs text-muted-foreground mt-2">
                Owner contact not available
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <MessageSquare className="w-4 h-4" />
              <h3 className="font-medium">Developer & Maintainer</h3>
            </div>
            <p className="text-sm text-muted-foreground mb-3">
              Reach out for technical issues, feature requests, or security
              concerns.
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={ownerLink}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 transition-colors ${
                  !tgUsername ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                Developer
              </a>
              <a
                href={botLink}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium border border-input bg-background hover:bg-accent hover:text-accent-foreground h-10 px-4 py-2 transition-colors ${
                  !tgBot ? 'pointer-events-none opacity-50' : ''
                }`}
              >
                Telegram Bot
              </a>
            </div>
          </div>

          <div className="rounded-lg border p-4 bg-background/50">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-4 h-4" />
              <h3 className="font-medium">Status & Info</h3>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-xs px-2 py-1 rounded-md border ${
                  directLogin
                    ? 'bg-green-500/10 text-green-600 dark:text-green-400'
                    : 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                }`}
              >
                Direct Login: {directLogin ? 'Enabled' : 'Disabled'}
              </span>
              {sidebarTitle && (
                <span className="text-xs px-2 py-1 rounded-md border bg-background/60">
                  {sidebarTitle}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-background border rounded-lg p-4 sm:p-6 mb-6 divshadow">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4" />
            <h3 className="text-md font-medium">Resources & Links</h3>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/study"
            className="inline-flex h-10 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            Study Home
          </Link>
          <Link
            href="/study/batches"
            className="inline-flex h-10 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            Batches
          </Link>
          <Link
            href="/study/mybatches"
            className="inline-flex h-10 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground"
          >
            My Batches
          </Link>
        </div>
      </div>

      <div className="bg-background border rounded-lg p-4 sm:p-6 divshadow">
        <div className="flex items-center gap-2 mb-3">
          <Rocket className="w-4 h-4" />
          <h3 className="text-md font-medium">Powered by</h3>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Next.js
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Tailwind CSS
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            TypeScript
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            MongoDB
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            Mongoose
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            shadcn/ui
          </span>
          <span className="px-2 py-1 rounded-md border bg-background/60">
            lucide-icons
          </span>
        </div>
      </div>
    </div>
  );
}
