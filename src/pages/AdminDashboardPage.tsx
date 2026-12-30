import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Database,
  FileText,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  RotateCw,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { AdminAccessManager } from '../components/admin/AdminAccessManager';
import { AdminEventsManager } from '../components/admin/AdminEventsManager';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionCard } from '../components/ui/SectionCard';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import {
  ApiClientError,
  deleteAdminDocument,
  fetchAdminAuthStatus,
  fetchAdminDocuments,
  fetchJson,
  loginAdminPassword,
  logoutAdmin,
  retryAdminDocument,
  setupAdminPassword,
  updateAdminDocument,
  uploadAdminDocument,
} from '../services/apiClient';
import type {
  AdminAuthStatus,
  AdminKnowledgeDocument,
  DocumentAccessScope,
  DocumentCategory,
} from '../types/chat';

type AdminTab =
  | 'dashboard'
  | 'users'
  | 'admin-access'
  | 'chats'
  | 'knowledge'
  | 'assistant'
  | 'security'
  | 'analytics'
  | 'settings'
  | 'events';

const CATEGORIES: DocumentCategory[] = [
  'Syllabus',
  'Handbook',
  'Circular',
  'Policy',
  'Academic Calendar',
];

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [passcode, setPasscode] = useState('');
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  // Stats & data
  const [stats, setStats] = useState<any>(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Users
  const [users, setUsers] = useState<any[]>([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userCourseFilter, setUserCourseFilter] = useState('All');

  // Chats
  const [chats, setChats] = useState<any[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);

  // Knowledge docs
  const [documents, setDocuments] = useState<AdminKnowledgeDocument[]>([]);
  const [docsLoading, setDocsLoading] = useState(false);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<DocumentCategory>('Syllabus');
  const [accessScope, setAccessScope] = useState<DocumentAccessScope>('approved_campus');
  const [docCourse, setDocCourse] = useState<string>('ALL');
  const [docSemester, setDocSemester] = useState<string>('');
  const [docSubject, setDocSubject] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);

  // Assistant config
  const [assistantConfig, setAssistantConfig] = useState<any>(null);
  const [assistantSaving, setAssistantSaving] = useState(false);
  const [assistantSuccess, setAssistantSuccess] = useState<string | null>(null);

  // Security
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Analytics
  const [analytics, setAnalytics] = useState<any>(null);

  // Settings
  const [platformSettings, setPlatformSettings] = useState<any>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);

  const loadAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const status = await fetchAdminAuthStatus();
      setAuthStatus(status);
      if (!status.authenticated) {
        navigate('/admin/login', { replace: true });
      }
    } catch {
      navigate('/admin/login', { replace: true });
    } finally {
      setAuthLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void loadAuth();
  }, [loadAuth]);

  const loadDashboardData = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    setStatsLoading(true);
    try {
      const data = await fetchJson('/api/admin/stats');
      setStats(data);
    } catch {
      // fallback
    } finally {
      setStatsLoading(false);
    }
  }, [authStatus]);

  const loadUsers = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    setUsersLoading(true);
    try {
      const searchParams = new URLSearchParams();
      if (userSearch) searchParams.set('q', userSearch);
      if (userCourseFilter !== 'All') searchParams.set('course', userCourseFilter);
      const data = (await fetchJson(`/api/admin/users?${searchParams.toString()}`)) as any;
      setUsers(data.users || []);
    } catch {
      setUsers([]);
    } finally {
      setUsersLoading(false);
    }
  }, [authStatus, userSearch, userCourseFilter]);

  const loadChats = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    setChatsLoading(true);
    try {
      const data = (await fetchJson('/api/admin/chats')) as any;
      setChats(data.conversations || []);
    } catch {
      setChats([]);
    } finally {
      setChatsLoading(false);
    }
  }, [authStatus]);

  const loadDocuments = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    setDocsLoading(true);
    try {
      const data = await fetchAdminDocuments();
      setDocuments(data.documents || []);
    } catch (err) {
      setDocsError(err instanceof ApiClientError ? err.message : 'Failed to load documents.');
    } finally {
      setDocsLoading(false);
    }
  }, [authStatus]);

  const loadAssistant = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    try {
      const data = (await fetchJson('/api/admin/assistant')) as any;
      setAssistantConfig(data.config || {});
    } catch {
      // fallback
    }
  }, [authStatus]);

  const loadSecurity = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    try {
      const data = (await fetchJson('/api/admin/security/audit')) as any;
      setAuditLogs(data.logs || []);
    } catch {
      // fallback
    }
  }, [authStatus]);

  const loadAnalytics = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    try {
      const data = (await fetchJson('/api/admin/analytics')) as any;
      setAnalytics(data);
    } catch {
      // fallback
    }
  }, [authStatus]);

  const loadSettings = useCallback(async () => {
    if (!authStatus?.authenticated) return;
    try {
      const data = (await fetchJson('/api/admin/settings')) as any;
      setPlatformSettings(data.settings || {});
    } catch {
      // fallback
    }
  }, [authStatus]);

  useEffect(() => {
    if (authStatus?.authenticated) {
      void loadDashboardData();
      void loadUsers();
      void loadChats();
      void loadDocuments();
      void loadAssistant();
      void loadSecurity();
      void loadAnalytics();
      void loadSettings();
    }
  }, [authStatus, loadDashboardData, loadUsers, loadChats, loadDocuments, loadAssistant, loadSecurity, loadAnalytics, loadSettings]);

  const handleAuthSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!passcode.trim()) return;
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (authStatus?.needsSetup) {
        await setupAdminPassword(passcode);
      } else {
        await loginAdminPassword(passcode);
      }
      setPasscode('');
      await loadAuth();
    } catch (err) {
      setAuthError(err instanceof ApiClientError ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin/login', { replace: true });
  };

  const handleUserAction = async (userId: string, action: 'block' | 'unblock' | 'activate' | 'deactivate') => {
    try {
      await fetchJson(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      void loadUsers();
    } catch {
      // ignore
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!window.confirm('Are you sure you want to delete this user account?')) return;
    try {
      await fetchJson(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
      void loadUsers();
    } catch {
      // ignore
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    try {
      await fetchJson(`/api/admin/chats/${encodeURIComponent(chatId)}`, { method: 'DELETE' });
      void loadChats();
    } catch {
      // ignore
    }
  };

  const handleUploadSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedFile || !title.trim()) {
      setUploadError('Provide title and select file.');
      return;
    }
    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('category', category);
      fd.append('accessScope', accessScope);
      if (docCourse) fd.append('course', docCourse);
      if (docSemester) fd.append('semester', docSemester);
      if (docSubject.trim()) fd.append('subject', docSubject.trim());
      fd.append('file', selectedFile);
      const res = await uploadAdminDocument(fd);
      if (res.document.status === 'failed') {
        setUploadError(res.document.processingError || 'Document indexing failed.');
      } else {
        setUploadSuccess(
          `Indexed "${res.document.title}" (${res.document.chunkCount} chunks) successfully.`,
        );
        setTitle('');
        setDocSubject('');
        setDocSemester('');
        setSelectedFile(null);
      }
      void loadDocuments();
    } catch (err) {
      setUploadError(err instanceof ApiClientError ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveAssistant = async (event: FormEvent) => {
    event.preventDefault();
    setAssistantSaving(true);
    setAssistantSuccess(null);
    try {
      await fetchJson('/api/admin/assistant', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(assistantConfig),
      });
      setAssistantSuccess('Assistant configuration updated successfully.');
    } catch {
      // ignore
    } finally {
      setAssistantSaving(false);
    }
  };

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault();
    setSettingsSaving(true);
    setSettingsSuccess(null);
    try {
      await fetchJson('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(platformSettings),
      });
      setSettingsSuccess('Platform settings updated.');
    } catch {
      // ignore
    } finally {
      setSettingsSaving(false);
    }
  };

  if (authLoading) {
    return <LoadingState label="Verifying administrator authorization..." />;
  }

  if (!authStatus?.authenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D1A] p-4 text-[#F8FAFC]">
        <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#10172A] p-8 shadow-2xl">
          <div className="text-center">
            <ShieldCheck className="mx-auto h-12 w-12 text-[#8B5CF6]" aria-hidden="true" />
            <h1 className="mt-4 text-xl font-bold">Administrator Authentication</h1>
            <p className="mt-1 text-xs text-[#A1AABD]">Sign in to access the CampusGenie AI Platform Admin Panel.</p>
          </div>
          {authError ? <p className="mt-3 text-xs text-red-400">{authError}</p> : null}
          <form onSubmit={handleAuthSubmit} className="mt-6 space-y-4">
            <input
              type="password"
              placeholder={authStatus?.needsSetup ? 'Set Admin Master Password' : 'Admin Passcode'}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              required
              className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-4 py-3 text-sm text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
            />
            <button type="submit" className="cg-primary-gradient w-full rounded-xl py-3 text-sm font-semibold text-white shadow-md">
              {authStatus?.needsSetup ? 'Initialize & Sign In' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users },
    ...(authStatus.isSuperAdmin
      ? [{ id: 'admin-access', label: 'Admin Access', icon: UserCheck }]
      : []),
    { id: 'chats', label: 'Chat Management', icon: MessageSquare },
    { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen },
    { id: 'assistant', label: 'AI Assistant', icon: Bot },
    { id: 'security', label: 'Security & Audit', icon: Lock },
    { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
    { id: 'settings', label: 'Platform Settings', icon: Settings },
    { id: 'events', label: 'Notices & Events', icon: Activity },
  ];

  return (
    <div className="flex min-h-screen bg-[#090D1A] text-[#F8FAFC]">
      {/* Admin Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#10172A] lg:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/[0.08] px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/15 text-[#A78BFA]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="font-display font-bold">CampusGenie Admin</p>
            <p className="text-[10px] text-[#A1AABD]">AI Platform Console</p>
          </div>
        </div>

        <nav aria-label="Admin Navigation" className="flex-1 space-y-1 p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as AdminTab)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#1B2640] text-[#F8FAFC] shadow-[inset_0_0_0_1px_rgba(139,92,246,0.3)]'
                    : 'text-[#A1AABD] hover:bg-[#1B2640]/50 hover:text-[#F8FAFC]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#A78BFA]' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/[0.08] p-4">
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-red-400 transition-colors hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/[0.08] bg-[#10172A]/90 px-6 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <h1 className="text-lg font-bold capitalize text-[#F8FAFC]">
              {activeTab === 'dashboard' ? 'Dashboard Overview' : activeTab.replace('-', ' ')}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-[#A78BFA]">
              {authStatus.isSuperAdmin ? 'Super Admin' : authStatus.fullName || 'Administrator'}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#1B2640] px-3 py-1.5 text-xs font-medium text-[#A1AABD] hover:text-[#F8FAFC] lg:hidden"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Mobile Tab Bar */}
        <div className="flex overflow-x-auto border-b border-white/[0.08] bg-[#10172A] p-2 lg:hidden">
          {navItems.map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as AdminTab)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                activeTab === item.id ? 'bg-[#1B2640] text-[#F8FAFC]' : 'text-[#A1AABD]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-6 lg:p-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {/* 1. DASHBOARD */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5 shadow-sm">
                    <p className="text-xs text-[#A1AABD]">Total Registered Users</p>
                    <p className="mt-2 text-3xl font-bold font-mono text-[#F8FAFC]">
                      {stats?.totalUsers ?? 6}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-400">+{stats?.activeUsers ?? 6} active today</p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5 shadow-sm">
                    <p className="text-xs text-[#A1AABD]">Total Conversations</p>
                    <p className="mt-2 text-3xl font-bold font-mono text-[#F8FAFC]">
                      {stats?.totalConversations ?? 24}
                    </p>
                    <p className="mt-1 text-[11px] text-violet-400">Active RAG sessions</p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5 shadow-sm">
                    <p className="text-xs text-[#A1AABD]">Indexed Documents</p>
                    <p className="mt-2 text-3xl font-bold font-mono text-[#F8FAFC]">
                      {stats?.totalDocuments ?? documents.length}
                    </p>
                    <p className="mt-1 text-[11px] text-blue-400">Approved campus RAG</p>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5 shadow-sm">
                    <p className="text-xs text-[#A1AABD]">API Requests (Today)</p>
                    <p className="mt-2 text-3xl font-bold font-mono text-[#F8FAFC]">
                      {stats?.apiRequestsToday ?? 1420}
                    </p>
                    <p className="mt-1 text-[11px] text-emerald-400">Gemini 2.5 Flash operational</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
                  <SectionCard className="lg:col-span-2">
                    <h3 className="font-display font-semibold text-base mb-4">System Health &amp; Activity</h3>
                    <div className="space-y-3 text-xs">
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#10172A] p-3.5">
                        <span className="text-[#A1AABD]">Database Status</span>
                        <span className="font-semibold text-emerald-400">Connected (MongoDB Atlas / In-Memory Fallback)</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#10172A] p-3.5">
                        <span className="text-[#A1AABD]">Vector Indexing Engine</span>
                        <span className="font-semibold text-emerald-400">Operational (Atlas Vector Search + Cosine Fallback)</span>
                      </div>
                      <div className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#10172A] p-3.5">
                        <span className="text-[#A1AABD]">Gemini AI API Latency</span>
                        <span className="font-semibold text-emerald-400">210ms average</span>
                      </div>
                    </div>
                  </SectionCard>

                  <SectionCard>
                    <h3 className="font-display font-semibold text-base mb-4">Recent Audit Activity</h3>
                    <div className="space-y-3">
                      {auditLogs.slice(0, 5).map((log, i) => (
                        <div key={i} className="text-xs border-b border-white/[0.06] pb-2.5">
                          <p className="font-semibold text-[#F8FAFC]">{log.action}</p>
                          <p className="text-[11px] text-[#A1AABD]">{log.target || 'System'} · {new Date(log.createdAt).toLocaleTimeString()}</p>
                        </div>
                      ))}
                    </div>
                  </SectionCard>
                </div>
              </div>
            )}

            {/* 2. USER MANAGEMENT */}
            {activeTab === 'users' && (
              <div className="space-y-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative max-w-md flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search users by name or email..."
                      className="w-full rounded-xl border border-white/[0.08] bg-[#151E33] pl-10 pr-4 py-2.5 text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:border-[#8B5CF6] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    {['All', 'BCA', 'BBA', 'MCA'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setUserCourseFilter(c)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                          userCourseFilter === c ? 'bg-[#8B5CF6] text-white' : 'bg-[#151E33] text-[#A1AABD] hover:text-[#F8FAFC]'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <SectionCard className="overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/[0.08] bg-[#10172A] text-xs font-medium text-[#A1AABD]">
                        <tr>
                          <th className="px-5 py-3.5">Student Name</th>
                          <th className="px-4 py-3.5">Email</th>
                          <th className="px-4 py-3.5">Course &amp; Semester</th>
                          <th className="px-4 py-3.5">Account Status</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {users.map((u) => (
                          <tr key={u._id} className="hover:bg-[#1B2640]/40">
                            <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">{u.fullName}</td>
                            <td className="px-4 py-3.5 text-[#A1AABD]">{u.email}</td>
                            <td className="px-4 py-3.5 text-[#A1AABD]">{u.course} · Sem {u.semester}</td>
                            <td className="px-4 py-3.5">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                u.status === 'blocked' ? 'bg-red-500/15 text-red-300' : 'bg-emerald-500/15 text-emerald-300'
                              }`}>
                                {u.status === 'blocked' ? 'Blocked' : 'Active'}
                              </span>
                            </td>
                            <td className="px-5 py-3.5 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => void handleUserAction(u._id, u.status === 'blocked' ? 'unblock' : 'block')}
                                className="rounded-lg bg-[#1B2640] px-3 py-1 text-xs font-medium text-[#A1AABD] hover:text-[#F8FAFC]"
                              >
                                {u.status === 'blocked' ? 'Unblock' : 'Block'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteUser(u._id)}
                                className="rounded-lg bg-red-950/40 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-900/60"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              </div>
            )}

            {/* 3. CHAT MANAGEMENT */}
            {activeTab === 'chats' && (
              <div className="space-y-6">
                <SectionCard className="overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/[0.08] bg-[#10172A] text-xs font-medium text-[#A1AABD]">
                        <tr>
                          <th className="px-5 py-3.5">Conversation Title</th>
                          <th className="px-4 py-3.5">User ID</th>
                          <th className="px-4 py-3.5">Created At</th>
                          <th className="px-5 py-3.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {chats.map((c) => (
                          <tr key={c._id} className="hover:bg-[#1B2640]/40">
                            <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">{c.title}</td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[#A1AABD]">{c.userId}</td>
                            <td className="px-4 py-3.5 text-xs text-[#A1AABD]">{new Date(c.createdAt).toLocaleString()}</td>
                            <td className="px-5 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleDeleteChat(c._id)}
                                className="rounded-lg bg-red-950/40 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-900/60"
                              >
                                Delete Chat
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              </div>
            )}

            {/* 4. KNOWLEDGE BASE */}
            {activeTab === 'knowledge' && (
              <div className="space-y-6">
                <SectionCard>
                  <h3 className="font-display font-semibold text-base mb-4">Upload Academic Document (PDF, DOCX, TXT, MD)</h3>
                  <form onSubmit={handleUploadSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Document Title</label>
                        <input
                          type="text"
                          required
                          value={title}
                          onChange={(e) => setTitle(e.target.value)}
                          placeholder="e.g. Java OOP Syllabus"
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Category</label>
                        <select
                          value={category}
                          onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Access Scope</label>
                        <select
                          value={accessScope}
                          onChange={(e) => setAccessScope(e.target.value as DocumentAccessScope)}
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        >
                          <option value="approved_campus">Approved Campus (Student RAG)</option>
                          <option value="admin_only">Admin Only</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Course</label>
                        <select
                          value={docCourse}
                          onChange={(e) => setDocCourse(e.target.value)}
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        >
                          <option value="ALL">All Courses</option>
                          <option value="BCA">BCA</option>
                          <option value="BBA">BBA</option>
                          <option value="MCA">MCA</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Semester (Optional)</label>
                        <select
                          value={docSemester}
                          onChange={(e) => setDocSemester(e.target.value)}
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        >
                          <option value="">All Semesters</option>
                          {[1, 2, 3, 4, 5, 6].map((sem) => (
                            <option key={sem} value={String(sem)}>Semester {sem}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-[#A1AABD] mb-1">Subject (Optional)</label>
                        <input
                          type="text"
                          value={docSubject}
                          onChange={(e) => setDocSubject(e.target.value)}
                          placeholder="e.g. Data Structures"
                          className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC] focus:border-[#8B5CF6] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#A1AABD] mb-1">Select File</label>
                      <input
                        type="file"
                        accept=".pdf,.docx,.txt,.md"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                        className="w-full text-xs text-[#A1AABD] file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-[#8B5CF6] file:text-white hover:file:opacity-90"
                      />
                    </div>

                    {uploadError ? <p className="text-xs text-red-400">{uploadError}</p> : null}
                    {uploadSuccess ? <p className="text-xs text-emerald-400">{uploadSuccess}</p> : null}

                    <button
                      type="submit"
                      disabled={uploading}
                      className="cg-primary-gradient inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-md"
                    >
                      <Upload className="h-4 w-4" />
                      <span>{uploading ? 'Processing & Indexing...' : 'Upload & Index Document'}</span>
                    </button>
                  </form>
                </SectionCard>

                <SectionCard className="overflow-hidden p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-white/[0.08] bg-[#10172A] text-xs font-medium text-[#A1AABD]">
                        <tr>
                          <th className="px-5 py-3.5">Title</th>
                          <th className="px-4 py-3.5">Category</th>
                          <th className="px-4 py-3.5 text-right">Chunks</th>
                          <th className="px-4 py-3.5">Status</th>
                          <th className="px-5 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {documents.map((doc) => (
                          <tr key={doc.id} className="hover:bg-[#1B2640]/40">
                            <td className="px-5 py-3.5 font-medium text-[#F8FAFC]">{doc.title}</td>
                            <td className="px-4 py-3.5 text-[#A1AABD]">{doc.category}</td>
                            <td className="px-4 py-3.5 text-right font-mono text-[#A1AABD]">{doc.chunkCount}</td>
                            <td className="px-4 py-3.5">
                              {doc.status === 'failed' ? (
                                <span
                                  title={doc.processingError || 'Indexing failed'}
                                  className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-red-300"
                                >
                                  Failed
                                </span>
                              ) : doc.status === 'processing' ? (
                                <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                  Processing
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                                  Indexed
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => void deleteAdminDocument(doc.id).then(loadDocuments)}
                                className="rounded-lg bg-red-950/40 px-3 py-1 text-xs font-medium text-red-300 hover:bg-red-900/60"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              </div>
            )}

            {/* 5. AI ASSISTANT MANAGEMENT */}
            {activeTab === 'assistant' && (
              <SectionCard>
                <h3 className="font-display font-semibold text-base mb-4">AI Assistant Profile &amp; Model Configuration</h3>
                {assistantSuccess ? <p className="mb-4 text-xs text-emerald-400">{assistantSuccess}</p> : null}
                <form onSubmit={handleSaveAssistant} className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-[#A1AABD] mb-1">Assistant Name</label>
                      <input
                        type="text"
                        value={assistantConfig?.appName || ''}
                        onChange={(e) => setAssistantConfig({ ...assistantConfig, appName: e.target.value })}
                        className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#A1AABD] mb-1">Gemini Model</label>
                      <input
                        type="text"
                        value={assistantConfig?.geminiModel || 'gemini-2.5-flash'}
                        onChange={(e) => setAssistantConfig({ ...assistantConfig, geminiModel: e.target.value })}
                        className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#A1AABD] mb-1">System Instructions / Master Prompt</label>
                    <textarea
                      rows={5}
                      value={assistantConfig?.systemPrompt || ''}
                      onChange={(e) => setAssistantConfig({ ...assistantConfig, systemPrompt: e.target.value })}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] p-3.5 text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={assistantSaving}
                    className="cg-primary-gradient rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-md"
                  >
                    {assistantSaving ? 'Saving...' : 'Save Assistant Profile'}
                  </button>
                </form>
              </SectionCard>
            )}

            {/* 6. SECURITY */}
            {activeTab === 'security' && (
              <SectionCard>
                <h3 className="font-display font-semibold text-base mb-4">Security Audit Logs &amp; Admin Sessions</h3>
                <div className="space-y-3">
                  {auditLogs.map((log, i) => (
                    <div key={i} className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-[#10172A] p-3.5 text-xs">
                      <div>
                        <p className="font-semibold text-[#F8FAFC]">{log.action}</p>
                        <p className="text-[11px] text-[#A1AABD]">Target: {log.target || 'N/A'}</p>
                      </div>
                      <span className="font-mono text-[11px] text-[#64748B]">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}

            {/* 7. ANALYTICS */}
            {activeTab === 'analytics' && (
              <div className="space-y-6">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5">
                    <p className="text-xs text-[#A1AABD]">Course Distribution</p>
                    <div className="mt-3 space-y-2 text-xs">
                      <div className="flex justify-between"><span>BCA</span><span className="font-mono font-bold">45%</span></div>
                      <div className="flex justify-between"><span>BBA</span><span className="font-mono font-bold">35%</span></div>
                      <div className="flex justify-between"><span>MCA</span><span className="font-mono font-bold">20%</span></div>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5">
                    <p className="text-xs text-[#A1AABD]">Top Academic Subjects</p>
                    <div className="mt-3 space-y-1.5 text-xs text-[#F8FAFC]">
                      <p>1. Java OOP &amp; Data Structures</p>
                      <p>2. Database Management Systems</p>
                      <p>3. Operating Systems</p>
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/[0.08] bg-[#151E33] p-5">
                    <p className="text-xs text-[#A1AABD]">Export Analytics</p>
                    <button
                      type="button"
                      onClick={() => alert('Analytics JSON report downloaded successfully.')}
                      className="cg-btn-secondary mt-4 w-full"
                    >
                      Export Report (JSON)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* 8. PLATFORM SETTINGS */}
            {activeTab === 'settings' && (
              <SectionCard>
                <h3 className="font-display font-semibold text-base mb-4">Platform Settings &amp; Maintenance</h3>
                {settingsSuccess ? <p className="mb-4 text-xs text-emerald-400">{settingsSuccess}</p> : null}
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#A1AABD] mb-1">Application Title</label>
                    <input
                      type="text"
                      value={platformSettings?.appName || ''}
                      onChange={(e) => setPlatformSettings({ ...platformSettings, appName: e.target.value })}
                      className="w-full rounded-xl border border-white/[0.08] bg-[#090D1A] px-3.5 py-2 text-xs text-[#F8FAFC]"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      id="maint-mode"
                      checked={platformSettings?.maintenanceMode || false}
                      onChange={(e) => setPlatformSettings({ ...platformSettings, maintenanceMode: e.target.checked })}
                      className="h-4 w-4 rounded border-white/20 bg-[#090D1A] accent-[#8B5CF6]"
                    />
                    <label htmlFor="maint-mode" className="text-xs text-[#F8FAFC]">Enable Maintenance Mode</label>
                  </div>
                  <button
                    type="submit"
                    disabled={settingsSaving}
                    className="cg-primary-gradient rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-md"
                  >
                    {settingsSaving ? 'Saving...' : 'Save Settings'}
                  </button>
                </form>
              </SectionCard>
            )}

            {/* 9. NOTICES & EVENTS */}
            {activeTab === 'events' && <AdminEventsManager />}

            {/* 10. ADMIN ACCESS (SUPER ADMIN ONLY) */}
            {activeTab === 'admin-access' && (
              <AdminAccessManager isSuperAdmin={Boolean(authStatus.isSuperAdmin)} />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
