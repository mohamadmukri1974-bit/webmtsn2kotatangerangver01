import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  Calendar,
  Database,
  ExternalLink,
  FileDown,
  FileStack,
  FolderOpen,
  GitBranch,
  GraduationCap,
  HardDrive,
  Images,
  LayoutDashboard,
  Link2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquareQuote,
  Newspaper,
  School,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminRole,
  AdminSection,
  AgendaEvent,
  Announcement,
  BackupRestoreOptions,
  BackupRestoreResult,
  CmsData,
  DocumentItem,
  DynamicLink,
  FirebaseMeta,
  GalleryItem,
  NewsPost,
  SchoolProfile,
  SpmbInfo,
  TestimonialMessage,
  WebsitePage,
  WorkflowStatus,
} from '../../types/cms';
import { ROLE_LABELS, formatDateId } from '../../lib/utils';
import { BrandEmblem } from '../common/BrandEmblem';
import { LinksManager } from './LinksManager';
import {
  ActivityLogView,
  AgendaManager,
  GalleryManager,
  MessagesManager,
  NewsManager,
  ProfileManager,
} from './ContentManagers';
import {
  AnnouncementsManager,
  DocumentsManager,
  MediaLibraryManager,
  PagesManager,
  SpmbManager,
} from './CmsExtraManagers';
import { FirebaseSettings } from './FirebaseSettings';
import { BackupRestoreManager } from './BackupRestoreManager';
import { GithubDeployManager } from './GithubDeployManager';
import { TestimonialsManager } from './TestimonialsManager';

interface AdminDashboardProps {
  data: CmsData;
  userId: string;
  userEmail: string;
  userRole: AdminRole;
  firebaseMeta: FirebaseMeta;
  onViewPortal: () => void;
  onSignOut: () => Promise<void>;
  onSaveLink: (link: Omit<DynamicLink, 'id'> & { id?: string }) => Promise<void>;
  onSwapLinkOrder: (linkId: string, direction: 'up' | 'down') => Promise<void>;
  onDeleteLink: (id: string) => Promise<void>;
  onSaveNews: (post: Omit<NewsPost, 'id'> & { id?: string }) => Promise<void>;
  onDeleteNews: (id: string) => Promise<void>;
  onSaveAnnouncement: (item: Omit<Announcement, 'id'> & { id?: string }) => Promise<void>;
  onDeleteAnnouncement: (id: string) => Promise<void>;
  onSaveAgenda: (ev: Omit<AgendaEvent, 'id'> & { id?: string }) => Promise<void>;
  onDeleteAgenda: (id: string) => Promise<void>;
  onSaveGallery: (item: Omit<GalleryItem, 'id'> & { id?: string }) => Promise<void>;
  onDeleteGallery: (id: string) => Promise<void>;
  onSavePage: (page: Omit<WebsitePage, 'id'> & { id?: string }) => Promise<void>;
  onDeletePage: (id: string) => Promise<void>;
  onSaveDocument: (docItem: Omit<DocumentItem, 'id'> & { id?: string }) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onSaveSpmb: (info: SpmbInfo) => Promise<void>;
  onRefreshMedia: () => Promise<void>;
  onDeleteMedia: (id: string) => Promise<void>;
  onChangeWorkflow: (
    collection: 'news_posts' | 'announcements' | 'website_pages',
    id: string,
    status: WorkflowStatus,
  ) => Promise<void>;
  onSaveProfile: (profile: SchoolProfile) => Promise<void>;
  onToggleMessageRead: (id: string, isRead: boolean) => Promise<void>;
  onDeleteMessage: (id: string) => Promise<void>;
  onSaveTestimonial: (item: Omit<TestimonialMessage, 'created_at' | 'updated_at'>) => Promise<void>;
  onToggleTestimonialPublish: (id: string, isPublished: boolean) => Promise<void>;
  onDeleteTestimonial: (id: string) => Promise<void>;
  onExportBackup: (meta?: { fileName: string; itemCount: number }) => void;
  onImportBackup: (backup: CmsData) => Promise<void>;
  onRestoreWithOptions: (
    backup: CmsData,
    options: BackupRestoreOptions,
  ) => Promise<BackupRestoreResult>;
  onSeedInitialData: () => Promise<void>;
  onSaveUserRole: (entry: {
    uid: string;
    email: string;
    display_name: string;
    role: AdminRole;
  }) => Promise<void>;
  onDeleteUserRole: (uid: string) => Promise<void>;
}

const SECTION_META: Record<AdminSection, { label: string; group: string }> = {
  overview: { label: 'Dashboard', group: 'Utama' },
  news: { label: 'Berita & Artikel', group: 'Konten' },
  announcements: { label: 'Pengumuman', group: 'Konten' },
  agenda: { label: 'Agenda Sekolah', group: 'Konten' },
  gallery: { label: 'Galeri Foto & Video', group: 'Konten' },
  pages: { label: 'Halaman Website', group: 'Konten' },
  documents: { label: 'Dokumen Download', group: 'Konten' },
  spmb: { label: 'Informasi SPMB', group: 'Layanan' },
  media: { label: 'Media Library', group: 'Layanan' },
  links: { label: 'Menu Navigasi', group: 'Layanan' },
  profile: { label: 'Profil & Identitas', group: 'Layanan' },
  messages: { label: 'Pesan Masuk', group: 'Layanan' },
  testimonials: { label: 'Pesan & Testimoni', group: 'Layanan' },
  activity: { label: 'Log Aktivitas', group: 'Sistem' },
  backup: { label: 'Backup & Restore', group: 'Sistem' },
  github: { label: 'GitHub & Deploy', group: 'Sistem' },
  settings: { label: 'Pengguna & RBAC', group: 'Sistem' },
};

export function AdminDashboard(props: AdminDashboardProps) {
  const { data, userEmail, userRole } = props;
  const [section, setSection] = useState<AdminSection>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const canEditContent =
    userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'editor';
  const canEditSite = userRole === 'super_admin' || userRole === 'admin_website';
  const canManageMessages =
    userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'operator';
  const canViewLogs =
    userRole === 'super_admin' || userRole === 'admin_website' || userRole === 'kepala_madrasah';
  const canViewMedia =
    userRole === 'super_admin' ||
    userRole === 'admin_website' ||
    userRole === 'editor' ||
    userRole === 'kontributor' ||
    userRole === 'kepala_madrasah';
  const canManageSystem = userRole === 'super_admin';
  const isContributor = userRole === 'kontributor';

  const stats = useMemo(() => {
    const reviewNews = data.news.filter((n) => n.workflow_status === 'review').length;
    const reviewAnn = data.announcements.filter((a) => a.workflow_status === 'review').length;
    const reviewPages = data.pages.filter((p) => p.workflow_status === 'review').length;
    const pendingReviews = reviewNews + reviewAnn + reviewPages;
    const unreadMessages = data.messages.filter((m) => !m.is_read).length;
    const pendingTestimonials = (data.testimonials || []).filter((t) => !t.is_published).length;

    return {
      newsTotal: data.news.length,
      newsPublished: data.news.filter((n) => n.is_published).length,
      annTotal: data.announcements.length,
      annPublished: data.announcements.filter((a) => a.is_published).length,
      pagesTotal: data.pages.length,
      pagesPublished: data.pages.filter((p) => p.is_published).length,
      galleryTotal: data.gallery.length,
      galleryPublished: data.gallery.filter((g) => g.is_published).length,
      agendaTotal: data.agenda.length,
      agendaPublished: data.agenda.filter((a) => a.is_published).length,
      docsTotal: data.documents.length,
      docsPublished: data.documents.filter((d) => d.is_published).length,
      linksActive: data.links.filter((l) => l.is_active).length,
      usersCount: (data.userRoles?.length || 0) + 1,
      unreadMessages,
      pendingTestimonials,
      totalMessages: data.messages.length,
      pendingReviews,
      totalNotifications: unreadMessages + pendingReviews + pendingTestimonials,
      reviewNews,
      reviewAnn,
      reviewPages,
    };
  }, [data]);

  const distributionRows = useMemo(() => {
    const rows = [
      { label: 'Berita', published: stats.newsPublished, total: stats.newsTotal, color: 'from-[#2563EB] to-[#06B6D4]' },
      { label: 'Pengumuman', published: stats.annPublished, total: stats.annTotal, color: 'from-[#06B6D4] to-[#2563EB]' },
      { label: 'Halaman', published: stats.pagesPublished, total: stats.pagesTotal, color: 'from-[#6941C6] to-[#2563EB]' },
      { label: 'Agenda', published: stats.agendaPublished, total: stats.agendaTotal, color: 'from-[#D6AE54] to-[#B38A2E]' },
      { label: 'Galeri', published: stats.galleryPublished, total: stats.galleryTotal, color: 'from-[#102B52] to-[#2563EB]' },
      { label: 'Dokumen', published: stats.docsPublished, total: stats.docsTotal, color: 'from-[#163B70] to-[#6941C6]' },
    ];
    const maxVal = Math.max(1, ...rows.map((r) => r.total));
    return { rows, maxVal };
  }, [stats]);

  const navGroups: Array<{
    title: string;
    items: Array<{
      key: AdminSection;
      label: string;
      Icon: typeof LayoutDashboard;
      count?: number;
      visible?: boolean;
    }>;
  }> = [
    {
      title: 'Utama',
      items: [{ key: 'overview', label: 'Dashboard', Icon: LayoutDashboard }],
    },
    {
      title: 'Manajemen Konten',
      items: [
        { key: 'news', label: 'Berita & Artikel', Icon: Newspaper, count: stats.newsTotal },
        { key: 'announcements', label: 'Pengumuman', Icon: Megaphone, count: stats.annTotal },
        { key: 'agenda', label: 'Agenda Sekolah', Icon: Calendar, count: stats.agendaTotal },
        { key: 'gallery', label: 'Galeri Media', Icon: Images, count: stats.galleryTotal },
        { key: 'pages', label: 'Halaman Website', Icon: FileStack, count: stats.pagesTotal },
        { key: 'documents', label: 'Dokumen Download', Icon: FileDown, count: stats.docsTotal },
      ],
    },
    {
      title: 'Portal & Layanan',
      items: [
        { key: 'spmb', label: 'Informasi SPMB', Icon: GraduationCap },
        { key: 'media', label: 'Media Library', Icon: FolderOpen, count: data.mediaAssets.length || undefined, visible: canViewMedia },
        { key: 'links', label: 'Menu Navigasi', Icon: Link2, count: stats.linksActive },
        { key: 'profile', label: 'Profil & Identitas', Icon: School },
        { key: 'messages', label: 'Pesan Masuk', Icon: Mail, count: stats.unreadMessages || undefined, visible: canManageMessages },
        { key: 'testimonials', label: 'Pesan & Testimoni', Icon: MessageSquareQuote, count: stats.pendingTestimonials || undefined },
      ],
    },
    {
      title: 'Sistem & Keamanan',
      items: [
        { key: 'activity', label: 'Log Aktivitas', Icon: Activity, visible: canViewLogs },
        { key: 'backup', label: 'Backup & Restore', Icon: HardDrive },
        { key: 'github', label: 'GitHub & Deploy', Icon: GitBranch, visible: canEditSite },
        { key: 'settings', label: 'RBAC & Pengaturan', Icon: Database },
      ],
    },
  ];

  function selectSection(next: AdminSection) {
    setSection(next);
    setSidebarOpen(false);
    setNotifOpen(false);
  }

  return (
    <div className="min-h-screen flex glass-mesh-bg text-[#0F172A] relative overflow-x-clip">
      {/* Subtle decorative mesh orbs */}
      <div className="glass-blob fixed top-[-120px] left-[220px] h-[360px] w-[360px] rounded-full bg-[#06B6D4]/25 -z-0" aria-hidden="true" />
      <div className="glass-blob fixed bottom-[-120px] right-[-60px] h-[380px] w-[380px] rounded-full bg-[#6941C6]/22 -z-0" aria-hidden="true" />

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#0B1E3B]/55 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[min(280px,85vw)] glass-sidebar text-slate-100 flex flex-col justify-between transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 pb-[env(safe-area-inset-bottom)] print:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-[68px] px-5 flex items-center justify-between border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-white/12 border border-white/20 backdrop-blur-md flex items-center justify-center shrink-0 shadow-md">
                <BrandEmblem
                  className="h-7 w-7 shrink-0"
                  variant="gold"
                  logoUrl={data.profile.logo_url}
                  alt={data.profile.school_name}
                />
              </div>
              <div className="min-w-0">
                <p className="font-editorial text-sm font-semibold text-white truncate">
                  {data.profile.short_name || data.profile.school_name}
                </p>
                <p className="text-[11px] text-[#D6AE54] font-medium truncate">CMS Glass Admin</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden h-10 w-10 inline-flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Tutup sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
            {navGroups.map((group) => {
              const visibleItems = group.items.filter((i) => i.visible !== false);
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.title} className="space-y-1">
                  <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-300/60 mb-1.5">
                    {group.title}
                  </p>
                  {visibleItems.map(({ key, label, Icon, count }) => {
                    const active = section === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => selectSection(key)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                          active
                            ? 'cms-nav-active text-white'
                            : 'text-slate-200/85 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-3 truncate">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[#F2DFAD]' : 'text-cyan-200/70'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </span>
                        {typeof count === 'number' && count > 0 && (
                          <span
                            className={`font-mono text-[11px] tabular-nums rounded-md px-1.5 py-0.5 ${
                              active
                                ? 'bg-white/20 text-white font-semibold'
                                : 'bg-white/[0.08] text-[#D6AE54]'
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-white/10 shrink-0">
          <div className="rounded-2xl bg-white/[0.08] backdrop-blur-md border border-white/15 p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-[#06B6D4] to-[#6941C6] text-white text-xs font-bold flex items-center justify-center shrink-0">
                {(userEmail[0] || 'A').toUpperCase()}
              </div>
              <div className="min-w-0 text-xs">
                <p className="text-[#F2DFAD] font-semibold truncate">{ROLE_LABELS[userRole]}</p>
                <p className="text-slate-300/90 truncate">{userEmail}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={props.onSignOut}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.06] hover:bg-white/15 text-white text-xs font-medium py-2 transition-colors cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar Admin</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 relative z-10">
        <header className="sticky top-0 z-30 h-[68px] glass-header px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Buka menu navigasi admin"
              className="lg:hidden h-11 w-11 inline-flex items-center justify-center -ml-2 rounded-xl text-[#102B52] hover:bg-white/60 transition-colors cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#64748B] hidden sm:inline">{SECTION_META[section].group}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-bold text-[#102B52] truncate">{SECTION_META[section].label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Real Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifikasi CMS"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative h-10 w-10 rounded-xl glass-card flex items-center justify-center text-[#102B52] hover:text-[#2563EB] cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {stats.totalNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-gradient-to-r from-[#6941C6] to-[#2563EB] text-[10px] font-bold text-white flex items-center justify-center">
                    {stats.totalNotifications > 99 ? '99+' : stats.totalNotifications}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed inset-x-3 top-[72px] sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 max-h-[75dvh] overflow-y-auto glass-modal rounded-2xl p-4 z-50 animate-modal-in">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/70">
                    <p className="text-xs font-bold text-[#102B52]">Notifikasi Real-Time</p>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-[#64748B] hover:text-[#102B52] cursor-pointer"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="mt-2.5 space-y-2 text-xs">
                    {stats.totalNotifications === 0 ? (
                      <p className="py-4 text-center text-[#64748B]">Tidak ada pesan baru atau konten menunggu review.</p>
                    ) : (
                      <>
                        {canManageMessages && stats.unreadMessages > 0 && (
                          <button
                            type="button"
                            onClick={() => selectSection('messages')}
                            className="w-full text-left p-2.5 rounded-xl bg-blue-50/80 hover:bg-blue-100/80 text-[#102B52] transition-colors cursor-pointer"
                          >
                            <strong>{stats.unreadMessages} pesan masuk</strong> belum dibaca.
                          </button>
                        )}
                        {stats.reviewNews > 0 && (
                          <button
                            type="button"
                            onClick={() => selectSection('news')}
                            className="w-full text-left p-2.5 rounded-xl bg-amber-50/80 hover:bg-amber-100/80 text-amber-900 transition-colors cursor-pointer"
                          >
                            <strong>{stats.reviewNews} berita</strong> menunggu review / persetujuan.
                          </button>
                        )}
                        {stats.reviewAnn > 0 && (
                          <button
                            type="button"
                            onClick={() => selectSection('announcements')}
                            className="w-full text-left p-2.5 rounded-xl bg-amber-50/80 hover:bg-amber-100/80 text-amber-900 transition-colors cursor-pointer"
                          >
                            <strong>{stats.reviewAnn} pengumuman</strong> menunggu review.
                          </button>
                        )}
                        {stats.reviewPages > 0 && (
                          <button
                            type="button"
                            onClick={() => selectSection('pages')}
                            className="w-full text-left p-2.5 rounded-xl bg-purple-50/80 hover:bg-purple-100/80 text-[#6941C6] transition-colors cursor-pointer"
                          >
                            <strong>{stats.reviewPages} halaman</strong> menunggu review.
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={props.onViewPortal}
              className="inline-flex items-center gap-1.5 rounded-xl glass-card px-3.5 py-2 text-xs font-semibold text-[#102B52] hover:text-[#2563EB] hover:bg-white/90 transition-all whitespace-nowrap cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Portal Publik</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-[max(1.5rem,env(safe-area-inset-bottom))] max-w-[1380px] w-full mx-auto">
          {section === 'overview' && (
            <div className="space-y-6">
              {/* Hero Welcome Glass Banner */}
              <div className="rounded-3xl glass-mesh-dark text-white p-6 sm:p-8 shadow-[0_18px_45px_rgba(16,43,82,0.22)] relative overflow-hidden border border-white/15">
                <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#D6AE54]">
                      {ROLE_LABELS[userRole]} · CMS Terpadu
                    </p>
                    <h1 className="mt-2 font-editorial text-2xl sm:text-3xl font-bold tracking-tight">
                      Selamat Datang di CMS {data.profile.short_name || data.profile.school_name}
                    </h1>
                    <p className="mt-1.5 text-sm text-slate-200/90 max-w-2xl">
                      Kelola publikasi berita, pengumuman, halaman website, agenda, galeri, dokumen, dan info SPMB secara langsung dari database Cloud Firestore.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2.5 shrink-0">
                    {(canEditContent || isContributor) && (
                      <button
                        type="button"
                        onClick={() => selectSection('news')}
                        className="rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 backdrop-blur-md text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
                      >
                        + Tulis Berita
                      </button>
                    )}
                    {canEditSite && (
                      <button
                        type="button"
                        onClick={() => selectSection('profile')}
                        className="rounded-xl bg-[#D6AE54] hover:bg-[#C89E3C] text-[#0B1E3B] text-xs font-bold px-4 py-2.5 shadow-md transition-colors cursor-pointer"
                      >
                        Pengaturan Identitas
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* KPI Glass Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  {
                    label: 'Total Berita',
                    value: stats.newsTotal,
                    sub: `${stats.newsPublished} terbit`,
                    target: 'news' as AdminSection,
                    Icon: Newspaper,
                    iconBg: 'from-[#2563EB] to-[#06B6D4]',
                  },
                  {
                    label: 'Pengumuman',
                    value: stats.annTotal,
                    sub: `${stats.annPublished} aktif`,
                    target: 'announcements' as AdminSection,
                    Icon: Megaphone,
                    iconBg: 'from-[#06B6D4] to-[#163B70]',
                  },
                  {
                    label: 'Halaman Website',
                    value: stats.pagesTotal,
                    sub: `${stats.pagesPublished} tampil`,
                    target: 'pages' as AdminSection,
                    Icon: FileStack,
                    iconBg: 'from-[#6941C6] to-[#2563EB]',
                  },
                  {
                    label: 'Galeri Media',
                    value: stats.galleryTotal,
                    sub: `${stats.galleryPublished} publik`,
                    target: 'gallery' as AdminSection,
                    Icon: Images,
                    iconBg: 'from-[#102B52] to-[#2563EB]',
                  },
                  {
                    label: 'Agenda Kegiatan',
                    value: stats.agendaTotal,
                    sub: `${stats.agendaPublished} terjadwal`,
                    target: 'agenda' as AdminSection,
                    Icon: Calendar,
                    iconBg: 'from-[#D6AE54] to-[#B38A2E]',
                  },
                  {
                    label: 'Dokumen Download',
                    value: stats.docsTotal,
                    sub: `${stats.docsPublished} tersedia`,
                    target: 'documents' as AdminSection,
                    Icon: FileDown,
                    iconBg: 'from-[#163B70] to-[#06B6D4]',
                  },
                  {
                    label: 'Pesan Masuk',
                    value: stats.totalMessages,
                    sub: `${stats.unreadMessages} belum dibaca`,
                    target: (canManageMessages ? 'messages' : 'overview') as AdminSection,
                    Icon: Mail,
                    iconBg: 'from-[#2563EB] to-[#6941C6]',
                  },
                  {
                    label: 'Pengguna Admin',
                    value: canManageSystem ? stats.usersCount : stats.pendingReviews,
                    sub: canManageSystem ? 'termasuk Super Admin' : 'menunggu review',
                    target: (canManageSystem ? 'settings' : 'news') as AdminSection,
                    Icon: canManageSystem ? Users : ShieldCheck,
                    iconBg: 'from-[#6941C6] to-[#102B52]',
                  },
                ].map((card) => {
                  const Icon = card.Icon;
                  return (
                    <button
                      key={card.label}
                      type="button"
                      onClick={() => selectSection(card.target)}
                      className="glass-card glass-card-hover rounded-2xl p-5 text-left flex flex-col justify-between cursor-pointer group"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#475569] group-hover:text-[#102B52] transition-colors">
                          {card.label}
                        </p>
                        <div className={`h-9 w-9 rounded-xl bg-gradient-to-br ${card.iconBg} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                          <Icon className="h-4 w-4" />
                        </div>
                      </div>
                      <div className="mt-3">
                        <p className="font-editorial text-3xl font-bold text-[#102B52] tabular-nums">
                          {card.value}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#64748B]">{card.sub}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Analytics Distribution + Quick Actions */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 glass-panel rounded-2xl p-6">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200/70">
                    <div>
                      <h2 className="font-editorial text-lg font-semibold text-[#102B52]">
                        Distribusi Konten Database
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Perbandingan item terbit vs total dokumen aktual di Firestore
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 space-y-4">
                    {distributionRows.rows.map((row) => {
                      const totalPct = Math.round((row.total / distributionRows.maxVal) * 100);
                      const pubPct = row.total > 0 ? Math.round((row.published / row.total) * 100) : 0;
                      return (
                        <div key={row.label} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#102B52]">{row.label}</span>
                            <span className="text-[#475569] tabular-nums">
                              <strong>{row.published}</strong> / {row.total} terbit ({pubPct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-slate-200/70 overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${row.color} transition-all duration-500`}
                              style={{ width: `${row.total === 0 ? 0 : Math.max(6, totalPct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-5 glass-panel rounded-2xl p-6">
                  <h2 className="font-editorial text-lg font-semibold text-[#102B52] pb-4 border-b border-slate-200/70">
                    Aksi Cepat CMS
                  </h2>
                  <div className="mt-2 divide-y divide-slate-200/60">
                    {[
                      { label: 'Kelola Berita & Workflow Review', desc: 'Tulis artikel, SEO, dan pratinjau publikasi.', target: 'news' as AdminSection },
                      { label: 'Buat Halaman No-Code', desc: 'Tambah halaman informasi baru tanpa coding.', target: 'pages' as AdminSection },
                      { label: 'Atur Informasi SPMB', desc: 'Banner, jadwal, persyaratan, dan tautan daftar.', target: 'spmb' as AdminSection },
                      { label: 'Media Library Firestore', desc: 'Lihat & kelola seluruh gambar yang diunggah.', target: 'media' as AdminSection },
                      { label: 'RBAC & Backup Data JSON', desc: 'Kelola 6 peran admin dan cadangkan database.', target: 'settings' as AdminSection },
                    ].map((action) => (
                      <button
                        key={action.target}
                        type="button"
                        onClick={() => selectSection(action.target)}
                        className="w-full py-3 px-2 -mx-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/60 transition-colors cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#102B52] group-hover:text-[#2563EB] transition-colors">
                            {action.label}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">{action.desc}</p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 text-[#64748B] group-hover:text-[#2563EB] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Latest News & Admin Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-6 glass-panel rounded-2xl p-6">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
                    <h2 className="font-editorial text-lg font-semibold text-[#102B52]">Berita Terbaru</h2>
                    <button
                      type="button"
                      onClick={() => selectSection('news')}
                      className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      Lihat semua
                    </button>
                  </div>
                  {data.news.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#64748B]">Belum ada berita tersimpan.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-slate-200/60">
                      {data.news.slice(0, 5).map((n) => (
                        <li key={n.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] truncate">{n.title}</p>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {n.category} · {n.is_published ? 'Terbit' : 'Draf / Review'}
                            </p>
                          </div>
                          <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                            {formatDateId(n.published_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="lg:col-span-6 glass-panel rounded-2xl p-6">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200/70">
                    <h2 className="font-editorial text-lg font-semibold text-[#102B52]">
                      {canViewLogs ? 'Aktivitas Administrator' : 'Pesan Terbaru'}
                    </h2>
                    {canViewLogs && (
                      <button
                        type="button"
                        onClick={() => selectSection('activity')}
                        className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
                      >
                        Audit lengkap
                      </button>
                    )}
                  </div>
                  {canViewLogs ? (
                    data.activityLogs.length === 0 ? (
                      <p className="py-10 text-center text-sm text-[#64748B]">Belum ada catatan aktivitas.</p>
                    ) : (
                      <ul className="mt-2 divide-y divide-slate-200/60">
                        {data.activityLogs.slice(0, 5).map((log) => (
                          <li key={log.id} className="py-3 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#102B52]">{log.summary}</p>
                              <p className="text-[11px] text-[#64748B] mt-0.5">
                                {log.actor_email} · {ROLE_LABELS[log.actor_role] || log.actor_role}
                              </p>
                            </div>
                            <span className="font-mono text-[10px] font-semibold text-[#6941C6] shrink-0">
                              {log.action}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )
                  ) : data.messages.length === 0 ? (
                    <p className="py-10 text-center text-sm text-[#64748B]">Tidak ada aktivitas terbaru.</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-slate-200/60">
                      {data.messages.slice(0, 5).map((m) => (
                        <li key={m.id} className="py-3 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#0F172A] truncate">{m.subject}</p>
                            <p className="text-xs text-[#64748B] mt-0.5">{m.sender_name}</p>
                          </div>
                          <span className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                            {formatDateId(m.created_at)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {section === 'news' && (
            <NewsManager
              news={data.news}
              canEdit={canEditContent || isContributor}
              userRole={userRole}
              userId={props.userId}
              onSave={props.onSaveNews}
              onDelete={props.onDeleteNews}
              onChangeWorkflow={(id, status) => props.onChangeWorkflow('news_posts', id, status)}
            />
          )}

          {section === 'announcements' && (
            <AnnouncementsManager
              announcements={data.announcements}
              userRole={userRole}
              userId={props.userId}
              onSave={props.onSaveAnnouncement}
              onDelete={props.onDeleteAnnouncement}
              onChangeWorkflow={(id, status) => props.onChangeWorkflow('announcements', id, status)}
            />
          )}

          {section === 'agenda' && (
            <AgendaManager
              agenda={data.agenda}
              canEdit={canEditContent}
              onSave={props.onSaveAgenda}
              onDelete={props.onDeleteAgenda}
            />
          )}

          {section === 'gallery' && (
            <GalleryManager
              gallery={data.gallery}
              canEdit={canEditContent}
              onSave={props.onSaveGallery}
              onDelete={props.onDeleteGallery}
            />
          )}

          {section === 'pages' && (
            <PagesManager
              pages={data.pages}
              userRole={userRole}
              userId={props.userId}
              onSave={props.onSavePage}
              onDelete={props.onDeletePage}
              onChangeWorkflow={(id, status) => props.onChangeWorkflow('website_pages', id, status)}
            />
          )}

          {section === 'documents' && (
            <DocumentsManager
              documents={data.documents}
              canEdit={canEditContent}
              onSave={props.onSaveDocument}
              onDelete={props.onDeleteDocument}
            />
          )}

          {section === 'spmb' && (
            <SpmbManager
              spmb={data.spmb}
              canEdit={canEditSite}
              onSave={props.onSaveSpmb}
            />
          )}

          {section === 'media' && canViewMedia && (
            <MediaLibraryManager
              assets={data.mediaAssets}
              canUpload={canEditContent || isContributor}
              canDelete={canEditContent}
              onRefresh={props.onRefreshMedia}
              onDelete={props.onDeleteMedia}
            />
          )}

          {section === 'links' && (
            <LinksManager
              links={data.links}
              canEdit={canEditSite}
              onSave={props.onSaveLink}
              onSwapOrder={props.onSwapLinkOrder}
              onDelete={props.onDeleteLink}
            />
          )}

          {section === 'profile' && (
            <ProfileManager
              profile={data.profile}
              canEdit={canEditSite}
              footerLinksCount={data.links.filter((l) => l.location === 'footer' && l.is_active).length}
              onManageFooterLinks={() => selectSection('links')}
              onSave={props.onSaveProfile}
            />
          )}

          {section === 'messages' && canManageMessages && (
            <MessagesManager
              messages={data.messages}
              canManage={canManageMessages}
              onToggleRead={props.onToggleMessageRead}
              onDelete={props.onDeleteMessage}
            />
          )}

          {section === 'testimonials' && (
            <TestimonialsManager
              items={data.testimonials || []}
              canEdit={canEditContent}
              onSave={props.onSaveTestimonial}
              onTogglePublish={props.onToggleTestimonialPublish}
              onDelete={props.onDeleteTestimonial}
            />
          )}

          {section === 'activity' && canViewLogs && (
            <ActivityLogView logs={data.activityLogs} />
          )}

          {section === 'backup' && (
            <BackupRestoreManager
              data={data}
              canRestore={canEditSite}
              onExportBackup={props.onExportBackup}
              onRestoreWithOptions={props.onRestoreWithOptions}
            />
          )}

          {section === 'github' && canEditSite && (
            <GithubDeployManager firebaseMeta={props.firebaseMeta} />
          )}

          {section === 'settings' && (
            <FirebaseSettings
              data={data}
              firebaseMeta={props.firebaseMeta}
              currentUserId={props.userId}
              canManageConfig={canManageSystem}
              onExportBackup={props.onExportBackup}
              onImportBackup={props.onImportBackup}
              onOpenBackupManager={() => selectSection('backup')}
              onSeedInitialData={props.onSeedInitialData}
              onSaveUserRole={props.onSaveUserRole}
              onDeleteUserRole={props.onDeleteUserRole}
            />
          )}
        </main>
      </div>
    </div>
  );
}
