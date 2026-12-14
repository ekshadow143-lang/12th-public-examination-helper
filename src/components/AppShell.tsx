import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Cloud,
  Compass,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Shield,
  WifiOff,
  X,
} from 'lucide-react';
import type { OfflineModeState } from '../lib/offlineStore';

export type AppRoute =
  | 'dashboard'
  | 'subjects'
  | 'quiz'
  | 'exam'
  | 'results'
  | 'analytics'
  | 'revision'
  | 'planner'
  | 'admin';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  userName: string;
  userEmail: string;
  isAdmin: boolean;
  isOfflineGuest?: boolean;
  offlineMode?: OfflineModeState;
  onToggleOfflineMode?: () => void;
  activeAttemptId: string | null;
  onResumeAttempt: () => void;
  onLogout: () => void;
  announcementBanner?: string;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'subjects', label: 'Subjects & Syllabus', icon: BookOpen },
  { id: 'quiz', label: 'Quiz & Mock Studio', icon: Compass },
  { id: 'analytics', label: 'Analytics & AI', icon: BarChart3 },
  { id: 'revision', label: 'Revision Center', icon: RotateCcw },
  { id: 'planner', label: 'Study Planner', icon: CalendarDays },
  { id: 'admin', label: 'Admin Console', icon: Shield, adminOnly: true },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  userName,
  userEmail,
  isAdmin,
  isOfflineGuest = false,
  offlineMode,
  onToggleOfflineMode,
  activeAttemptId,
  onResumeAttempt,
  onLogout,
  announcementBanner,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isOfflineActive = Boolean(offlineMode?.active);
  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.adminOnly || (isAdmin && !isOfflineGuest)
  );

  const renderNavLinks = (closeOnSelect = false) => (
    <nav className="space-y-1">
      {visibleItems.map((item) => {
        const Icon = item.icon;
        const active =
          activeRoute === item.id ||
          (item.id === 'quiz' && (activeRoute === 'results' || activeRoute === 'exam'));
        const label =
          item.id === 'analytics' && isOfflineActive ? 'Score Analytics' : item.label;
        return (
          <button
            type="button"
            key={item.id}
            onClick={() => {
              onNavigate(item.id);
              if (closeOnSelect) setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
              active
                ? 'bg-[#1D1630] text-[#F5F3FF] border border-[#8B5CF6]/45'
                : 'text-[#A79BBF] hover:text-[#F5F3FF] hover:bg-[#151020] border border-transparent'
            }`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C4B5FD]' : 'text-[#7C6E99]'}`} />
            <span className="truncate">{label}</span>
          </button>
        );
      })}
    </nav>
  );

  const renderOfflineToggle = () =>
    onToggleOfflineMode ? (
      <button
        type="button"
        onClick={onToggleOfflineMode}
        className={`w-full rounded-xl px-3 py-2.5 text-left border transition-colors ${
          isOfflineActive
            ? 'bg-[#1D1630] border-[#8B5CF6]/60 text-[#F5F3FF]'
            : 'bg-[#151020] border-[#2A1F42] text-[#A79BBF] hover:border-[#8B5CF6]/45 hover:text-[#F5F3FF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
          <span className="inline-flex items-center gap-1.5">
            {isOfflineActive ? (
              <WifiOff className="w-3.5 h-3.5 text-[#C4B5FD]" />
            ) : (
              <Cloud className="w-3.5 h-3.5 text-[#34D399]" />
            )}
            {isOfflineActive ? 'Offline Fail-Safe On' : 'Cloud Sync Mode'}
          </span>
          <span className="text-[10px] font-mono text-[#C4B5FD]">
            {isOfflineActive ? 'LOCAL' : 'CLOUD'}
          </span>
        </div>
        <div className="text-[10px] text-[#A79BBF] mt-1 leading-snug">
          {isOfflineActive
            ? '7,108 local MCQs · No AI · Click to switch to Cloud'
            : 'Switch to Offline Mode if cloud quota is full'}
        </div>
      </button>
    ) : null;

  return (
    <div className="min-h-screen bg-[#090711] text-[#F5F3FF] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#2A1F42] bg-[#0F0B19]">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[#2A1F42]/80">
          <div className="w-9 h-9 rounded-lg bg-[#1D1630] border border-[#8B5CF6]/40 flex items-center justify-center text-[#C4B5FD]">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-semibold text-sm text-[#F5F3FF] truncate">
              CBSE XII Prep
            </div>
            <div className="text-[11px] text-[#A79BBF] tabular-nums">Session 2026–27</div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavLinks(false)}</div>

        <div className="p-4 border-t border-[#2A1F42]/80 space-y-3">
          {renderOfflineToggle()}
          <div className="rounded-xl bg-[#151020] border border-[#2A1F42] p-3">
            <div className="text-xs font-semibold text-[#F5F3FF] truncate">{userName}</div>
            <div className="text-[11px] text-[#A79BBF] truncate">{userEmail}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#C4B5FD] mt-1.5">
              {isOfflineGuest
                ? 'Offline Practice Session'
                : isAdmin
                ? 'Administrator'
                : 'Class XII Student'}
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full btn-secondary rounded-xl px-3 py-2 text-xs font-medium inline-flex items-center justify-center gap-2 text-[#A79BBF] hover:text-[#F5F3FF]"
          >
            <LogOut className="w-3.5 h-3.5" />
            {isOfflineGuest ? 'Exit Offline Mode' : 'Sign Out'}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#090711]/80 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-[#0F0B19] border-r border-[#2A1F42] flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#2A1F42]">
              <div className="flex items-center gap-2.5">
                <GraduationCap className="w-5 h-5 text-[#C4B5FD]" />
                <span className="font-display font-semibold text-sm">CBSE XII Prep</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-[#A79BBF] hover:text-[#F5F3FF]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">{renderNavLinks(true)}</div>
            <div className="p-4 border-t border-[#2A1F42] space-y-3">
              {renderOfflineToggle()}
              <div className="text-xs text-[#A79BBF] truncate">{userEmail}</div>
              <button
                type="button"
                onClick={onLogout}
                className="w-full btn-secondary rounded-xl px-3 py-2 text-xs font-medium inline-flex items-center justify-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                {isOfflineGuest ? 'Exit Offline Mode' : 'Sign Out'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-[#2A1F42] bg-[#0F0B19]/95 backdrop-blur flex items-center justify-between">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="p-2 rounded-lg text-[#C4B5FD] hover:bg-[#1D1630]"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-semibold text-sm text-[#F5F3FF]">
            CBSE XII Prep · 2026–27
          </span>
          <div className="w-9" />
        </header>

        {/* Offline Fail-Safe Strip */}
        {isOfflineActive && (
          <div className="bg-[#1D1630] border-b border-[#8B5CF6]/45 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[#E9D5FF] flex items-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-[#C4B5FD] shrink-0" />
              <span>
                {offlineMode?.reason === 'quota_or_network_fallback'
                  ? 'Cloud database quota reached or offline — Fail-Safe Mode loaded all 7,108 MCQs locally (AI paused; reloading starts a fresh session).'
                  : 'Offline Fail-Safe Mode active — all 7,108 MCQs and non-AI features run locally (reloading starts a fresh session).'}
              </span>
            </div>
            {onToggleOfflineMode && (
              <button
                type="button"
                onClick={onToggleOfflineMode}
                className="btn-secondary rounded-lg px-3 py-1 text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 text-[#C4B5FD]"
              >
                <RefreshCw className="w-3 h-3" />
                {isOfflineGuest ? 'Sign In for Cloud Sync' : 'Retry Cloud Sync'}
              </button>
            )}
          </div>
        )}

        {/* Optional Announcement Banner (hidden when Offline Strip already explains status) */}
        {!isOfflineActive && announcementBanner && announcementBanner.trim() && (
          <div className="bg-[#1D1630] border-b border-[#8B5CF6]/35 px-6 py-2.5 text-xs text-[#C4B5FD]">
            {announcementBanner}
          </div>
        )}

        {/* Active Exam Recovery Strip */}
        {activeAttemptId && activeRoute !== 'exam' && !isOfflineActive && (
          <div className="bg-[#1D1630] border-b border-[#8B5CF6]/45 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#F5F3FF]">
              You have an in-progress timed examination saved in Firestore. Your countdown continues
              against the server deadline.
            </div>
            <button
              type="button"
              onClick={onResumeAttempt}
              className="btn-primary rounded-lg px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <PlayCircle className="w-4 h-4" />
              Resume Active Test
            </button>
          </div>
        )}

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
};
