import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Check,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  ScanText,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { useConversations } from '../context/ConversationsContext';
import { useSession } from '../context/SessionContext';

interface NavDestination {
  to: string;
  label: string;
  icon: typeof MessageSquare;
  group: 'tools' | 'system';
}

const NAV_DESTINATIONS: NavDestination[] = [
  { to: '/knowledge', label: 'Knowledge Hub', icon: BookOpen, group: 'tools' },
  { to: '/planner', label: 'Study Planner', icon: CalendarDays, group: 'tools' },
  { to: '/events', label: 'Campus Events', icon: LayoutDashboard, group: 'tools' },
  { to: '/scanner', label: 'Notice Scanner', icon: ScanText, group: 'tools' },
  { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck, group: 'system' },
  { to: '/settings', label: 'Settings', icon: Settings, group: 'system' },
];

function getPageTitle(pathname: string, activeConversationTitle?: string): string {
  if (pathname === '/chat' || pathname === '/') {
    return activeConversationTitle ? activeConversationTitle : 'Student Chat';
  }
  const match = NAV_DESTINATIONS.find((item) => item.to === pathname);
  if (match) {
    return match.label;
  }
  return 'Page Not Found';
}

function getInitials(fullName: string): string {
  return (
    fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'S'
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const {
    filteredConversations,
    activeConversation,
    activeConversationId,
    searchQuery,
    setSearchQuery,
    loadingHistory,
    historyError,
    refreshConversations,
    selectConversation,
    startNewChat,
    renameConversation,
    deleteConversation,
  } = useConversations();

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const toolItems = NAV_DESTINATIONS.filter((item) => item.group === 'tools');
  const systemItems = NAV_DESTINATIONS.filter((item) => item.group === 'system');
  const currentTitle = getPageTitle(location.pathname, activeConversation?.title);

  const handleNewChat = () => {
    startNewChat();
    setMobileMenuOpen(false);
    navigate('/chat');
  };

  const handleSelectConversation = (id: string) => {
    void selectConversation(id);
    setMobileMenuOpen(false);
    navigate('/chat');
  };

  const handleExpandAndSearch = () => {
    setDesktopCollapsed(false);
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 60);
  };

  const beginRename = (id: string, current: string) => {
    setEditingId(id);
    setEditingTitle(current);
  };

  const submitRename = async (event: FormEvent, id: string) => {
    event.preventDefault();
    const clean = editingTitle.trim();
    if (!clean) {
      setEditingId(null);
      return;
    }
    try {
      await renameConversation(id, clean);
    } finally {
      setEditingId(null);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
      navigate('/login', { replace: true });
    }
  };

  const renderCollapsedRail = () => (
    <div className="flex h-full flex-col items-center justify-between py-3">
      <div className="flex w-full flex-col items-center gap-3 px-2">
        <button
          type="button"
          onClick={handleNewChat}
          aria-label="CampusGenie Home"
          title="CampusGenie"
          className="flex h-10 w-10 items-center justify-center rounded-xl transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
        >
          <BrandMark compact />
        </button>

        <button
          type="button"
          onClick={() => setDesktopCollapsed(false)}
          aria-label="Expand sidebar"
          title="Expand sidebar"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
        >
          <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="my-0.5 h-px w-8 bg-slate-200 dark:bg-white/[0.08]" />

        <button
          type="button"
          onClick={handleNewChat}
          aria-label="New Chat"
          title="New Chat"
          className="cg-primary-gradient inline-flex h-10 w-10 items-center justify-center rounded-xl text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleExpandAndSearch}
          aria-label="Search conversations"
          title="Search conversations"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/chat')}
          aria-label="Student Chat"
          title="Student Chat"
          className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
            location.pathname === '/chat' || location.pathname === '/'
              ? 'bg-slate-100 text-violet-700 dark:bg-[#151E33] dark:text-[#A78BFA]'
              : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]'
          }`}
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="my-0.5 h-px w-8 bg-slate-200 dark:bg-white/[0.08]" />

        <nav aria-label="Workspace features" className="flex flex-col items-center gap-1.5">
          {toolItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                aria-label={item.label}
                title={item.label}
                className={({ isActive }) =>
                  `inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                    isActive
                      ? 'bg-slate-100 text-violet-700 dark:bg-[#151E33] dark:text-[#A78BFA]'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="flex w-full flex-col items-center gap-2 border-t border-slate-200 px-2 pt-3 dark:border-white/[0.08]">
        {systemItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.label}
              title={item.label}
              className={({ isActive }) =>
                `inline-flex h-9 w-9 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                  isActive
                    ? 'bg-slate-100 text-violet-700 dark:bg-[#151E33] dark:text-[#A78BFA]'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          );
        })}

        {user ? (
          <>
            <div
              title={`${user.fullName} · ${user.course} Sem ${user.semester}`}
              aria-label={`${user.fullName} profile`}
              className="cg-primary-gradient mt-1 flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white"
            >
              {getInitials(user.fullName)}
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              aria-label="Log out"
              title="Log out"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-red-950/35 dark:hover:text-red-300"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </button>
          </>
        ) : null}
      </div>
    </div>
  );

  const renderExpandedSidebar = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 px-4 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={handleNewChat}
          className="rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
        >
          <BrandMark />
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setDesktopCollapsed(true)}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="hidden h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] lg:inline-flex dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
          >
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] lg:hidden dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="space-y-2.5 p-3.5">
        <button
          type="button"
          onClick={handleNewChat}
          className="cg-primary-gradient flex min-h-[42px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold text-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6]"
        >
          <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>New Chat</span>
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#64748B]"
            aria-hidden="true"
          />
          <label htmlFor="sidebar-conversation-search" className="sr-only">
            Search conversations
          </label>
          <input
            ref={searchInputRef}
            id="sidebar-conversation-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search chats..."
            className="min-h-[38px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#8B5CF6] focus:bg-white focus:outline-none dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#F8FAFC] dark:placeholder:text-[#64748B] dark:focus:border-[#8B5CF6]"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear conversation search"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-1">
        <section aria-label="Recent conversations">
          <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-[#64748B]">
            Recent Conversations
          </p>

          {loadingHistory ? (
            <div className="space-y-1.5 px-2.5 py-1">
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-white/[0.05]" />
              <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-white/[0.05]" />
            </div>
          ) : historyError ? (
            <div className="px-2.5 py-2 text-xs text-red-600 dark:text-red-400">
              <p>{historyError}</p>
              <button
                type="button"
                onClick={() => void refreshConversations()}
                className="mt-1 font-medium underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          ) : filteredConversations.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-[#A1AABD]/80">
              {searchQuery.trim() ? 'No matching conversations.' : 'Start a chat to save history here.'}
            </p>
          ) : (
            <ul className="space-y-1">
              {filteredConversations.map((conv) => {
                const isSelected =
                  (location.pathname === '/chat' || location.pathname === '/') &&
                  activeConversationId === conv.id;
                if (editingId === conv.id) {
                  return (
                    <li key={conv.id}>
                      <form
                        onSubmit={(e) => void submitRename(e, conv.id)}
                        className="flex items-center gap-1 px-1"
                      >
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          autoFocus
                          maxLength={80}
                          aria-label="Conversation title"
                          className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-[#8B5CF6] bg-white px-2.5 text-xs text-slate-900 focus:outline-none dark:bg-[#090D1A] dark:text-[#F8FAFC]"
                        />
                        <button
                          type="submit"
                          aria-label="Save title"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-violet-600 hover:bg-slate-100 dark:text-[#A78BFA] dark:hover:bg-[#1B2640]"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-[#A1AABD] dark:hover:bg-[#1B2640]"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </form>
                    </li>
                  );
                }

                return (
                  <li key={conv.id} className="group flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className={`flex min-h-[38px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                        isSelected
                          ? 'bg-slate-100 font-medium text-slate-950 dark:bg-[#151E33] dark:text-[#F8FAFC] dark:shadow-[inset_0_0_0_1px_rgba(139,92,246,0.3)]'
                          : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#151E33]/70 dark:hover:text-[#F8FAFC]'
                      }`}
                    >
                      <MessageSquare
                        className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-violet-600 dark:text-[#A78BFA]' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{conv.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => beginRename(conv.id, conv.title)}
                      aria-label={`Rename conversation ${conv.title}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-70 transition-all hover:bg-slate-100 hover:text-slate-900 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] group-hover:opacity-100 dark:text-[#64748B] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteConversation(conv.id)}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 opacity-70 transition-all hover:bg-red-50 hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] group-hover:opacity-100 dark:text-[#64748B] dark:hover:bg-red-950/35 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <nav aria-label="Workspace features" className="space-y-5">
          <div>
            <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-[#64748B]">
              Campus Tools
            </p>
            <ul className="space-y-1">
              {toolItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        `flex min-h-[38px] items-center gap-3 whitespace-nowrap rounded-xl px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                          isActive
                            ? 'bg-slate-100 text-slate-950 dark:bg-[#151E33] dark:text-[#F8FAFC] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                            : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#151E33]/70 dark:hover:text-[#F8FAFC]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <p className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-[#64748B]">
              Account &amp; System
            </p>
            <ul className="space-y-1">
              {systemItems.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      className={({ isActive }) =>
                        `flex min-h-[38px] items-center gap-3 whitespace-nowrap rounded-xl px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                          isActive
                            ? 'bg-slate-100 text-slate-950 dark:bg-[#151E33] dark:text-[#F8FAFC] dark:shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]'
                            : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#151E33]/70 dark:hover:text-[#F8FAFC]'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-slate-200 p-3.5 dark:border-white/[0.08]">
        {user ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2.5 dark:border-white/[0.07] dark:bg-[#151E33]">
              <div
                aria-hidden="true"
                className="cg-primary-gradient flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
              >
                {getInitials(user.fullName)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-xs font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {user.fullName}
                  </p>
                  {user.isDemoAccount ? (
                    <span className="shrink-0 text-[10px] font-semibold tracking-wide text-violet-700 dark:text-[#A78BFA]">
                      DEMO
                    </span>
                  ) : null}
                </div>
                <p className="truncate text-[11px] text-slate-500 dark:text-[#A1AABD]">
                  {user.course} · Semester {user.semester}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={loggingOut}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-red-950/40 dark:hover:text-red-300"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090D1A] dark:text-[#F8FAFC]">
      <aside
        className={`hidden shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col dark:border-white/[0.08] dark:bg-[#10172A] ${
          desktopCollapsed ? 'w-[68px]' : 'w-[272px]'
        }`}
      >
        {desktopCollapsed ? renderCollapsedRail() : renderExpandedSidebar()}
      </aside>

      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#050814]/75 backdrop-blur-[2px] transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-[280px] max-w-[85vw] flex-col border-r border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#10172A]">
            {renderExpandedSidebar()}
          </aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-md sm:px-6 dark:border-white/[0.08] dark:bg-[#10172A]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="-ml-2 inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] lg:hidden dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="lg:hidden">
              <BrandMark />
            </div>

            <div className="hidden min-w-0 items-center gap-2 text-sm text-slate-500 lg:flex dark:text-[#A1AABD]">
              <span className="shrink-0">CampusGenie</span>
              <span aria-hidden="true">/</span>
              <span className="truncate font-medium text-slate-900 dark:text-[#F8FAFC]">
                {currentTitle}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings"
              className={({ isActive }) =>
                `inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] ${
                  isActive
                    ? 'bg-slate-100 text-slate-900 dark:bg-[#1B2640] dark:text-[#F8FAFC]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]'
                }`
              }
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
            </NavLink>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-5xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
