import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type {
  AdminRole,
  AgendaEvent,
  Announcement,
  BackupRestoreOptions,
  BackupRestoreResult,
  CmsData,
  ContactMessage,
  DocumentItem,
  DynamicLink,
  GalleryItem,
  NewsPost,
  SchoolProfile,
  SpmbInfo,
  TestimonialMessage,
  ToastMessage,
  WebsitePage,
  WorkflowStatus,
} from './types/cms';
import {
  extractFriendlyErrorMessage,
  firebaseMeta,
  isTransientOfflineError,
  testConnection,
} from './lib/firebase';
import { EMPTY_CMS_DATA } from './lib/seedData';
import {
  canRoleViewLogs,
  consumeGoogleRedirectResult,
  deleteAgenda,
  deleteAnnouncement,
  deleteDocument,
  deleteGallery,
  deleteLink,
  deleteMessage,
  deleteNews,
  deletePage,
  deleteTestimonial,
  deleteUserRole,
  loadCmsData,
  recordActivityLog,
  restoreBackupData,
  restoreBackupWithOptions,
  saveSchoolProfile,
  saveSpmbInfo,
  seedInitialMadrasahData,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutAdmin,
  submitContactMessage,
  submitPublicTestimonial,
  subscribeAuthChanges,
  swapLinkOrder,
  toggleMessageRead,
  toggleTestimonialPublished,
  updateWorkflowStatus,
  upsertAgenda,
  upsertAnnouncement,
  upsertDocument,
  upsertGallery,
  upsertLink,
  upsertNews,
  upsertPage,
  upsertTestimonial,
  upsertUserRole,
  type AdminUserState,
} from './lib/cmsService';
import { deleteMediaAsset, listMediaAssets } from './lib/mediaService';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { PublicPortal } from './components/public/PublicPortal';
import { AdminLogin } from './components/admin/AdminLogin';
import { AdminDashboard } from './components/admin/AdminDashboard';

type AppRoute = 'public' | 'admin';

function readInitialRoute(): AppRoute {
  if (
    window.location.hash.startsWith('#/admin') ||
    window.location.pathname === '/admin' ||
    window.location.pathname.startsWith('/admin/')
  ) {
    return 'admin';
  }
  return 'public';
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>(readInitialRoute);
  const [authReady, setAuthReady] = useState(false);
  const [data, setData] = useState<CmsData>(EMPTY_CMS_DATA);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUserState | null>(null);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const [unauthorizedInfo, setUnauthorizedInfo] = useState<{
    email: string;
    uid: string;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const refreshData = useCallback(
    async (role: AdminRole | null) => {
      setLoading(true);
      setLoadError(null);
      try {
        let loaded: CmsData;
        try {
          loaded = await loadCmsData(role);
        } catch (firstErr) {
          if (!isTransientOfflineError(firstErr)) throw firstErr;
          await new Promise((resolve) => setTimeout(resolve, 1200));
          loaded = await loadCmsData(role);
        }
        setData(loaded);
      } catch (err) {
        const msg = extractFriendlyErrorMessage(err, 'Gagal memuat data dari Firebase Firestore.');
        setLoadError(msg);
        pushToast('error', msg);
      } finally {
        setLoading(false);
      }
    },
    [pushToast],
  );

  async function logSafe(
    action: Parameters<typeof recordActivityLog>[1]['action'],
    entity: string,
    summary: string,
    entityId?: string,
    actorOverride?: AdminUserState,
  ) {
    const actor = actorOverride || adminUser;
    if (!actor) return;
    try {
      await recordActivityLog(actor, { action, entity, entity_id: entityId, summary });
    } catch {
      // avoid blocking primary action if activity_logs write fails transiently
    }
  }

  useEffect(() => {
    function handleHashChange() {
      setRoute(readInitialRoute());
    }
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Validate Firestore connectivity once on startup
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth Readiness Gate (+ consume redirect sign-in result on deployed standalone domains)
  useEffect(() => {
    void consumeGoogleRedirectResult().then((res) => {
      if (res.unauthorizedEmail && res.uid) {
        setUnauthorizedInfo({ email: res.unauthorizedEmail, uid: res.uid });
      }
      if (res.error) {
        setAuthRedirectError(res.error);
        setRoute('admin');
      } else if (res.admin) {
        setAuthRedirectError(null);
        setAdminUser(res.admin);
        setRoute('admin');
        void logSafe(
          'LOGIN',
          'auth',
          `Login Admin Google (redirect) berhasil (${res.admin.email})`,
          res.admin.id,
          res.admin,
        );
      }
    });

    const unsubscribe = subscribeAuthChanges(({ user, admin, unauthorizedEmail }) => {
      setAdminUser(admin);
      if (user && !admin && unauthorizedEmail) {
        setUnauthorizedInfo({ email: unauthorizedEmail, uid: user.uid });
      } else {
        setUnauthorizedInfo(null);
      }
      setAuthReady(true);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  // Load CMS data strictly after auth state is resolved
  useEffect(() => {
    if (!authReady) return;
    void refreshData(adminUser?.role ?? null);
  }, [authReady, adminUser?.id, adminUser?.role, refreshData]);

  // Automatically recover when internet connectivity returns
  useEffect(() => {
    function handleOnline() {
      if (authReady && loadError) {
        void refreshData(adminUser?.role ?? null);
      }
    }
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [authReady, loadError, adminUser?.role, refreshData]);

  // Keep browser tab title synced with CMS profile
  useEffect(() => {
    const title = data.profile.tagline
      ? `${data.profile.school_name} — ${data.profile.tagline}`
      : data.profile.school_name;
    if (title) document.title = title;
  }, [data.profile.school_name, data.profile.tagline]);

  function navigateToAdmin() {
    window.location.hash = '#/admin';
    setRoute('admin');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function navigateToPortal() {
    if (
      window.location.pathname === '/admin' ||
      window.location.pathname.startsWith('/admin/')
    ) {
      window.history.replaceState(null, '', '/');
    }
    window.location.hash = '';
    setRoute('public');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function handleLoginGoogle(): Promise<string | null> {
    setAuthRedirectError(null);
    const result = await signInWithGoogle();
    if (result.unauthorizedEmail && result.uid) {
      setUnauthorizedInfo({ email: result.unauthorizedEmail, uid: result.uid });
      return result.error || null;
    }
    if (result.error) return result.error;
    if (result.admin) {
      setUnauthorizedInfo(null);
      setAdminUser(result.admin);
      await logSafe(
        'LOGIN',
        'auth',
        `Login Admin Google berhasil (${result.admin.email})`,
        result.admin.id,
        result.admin,
      );
      await refreshData(result.admin.role);
      pushToast('success', 'Berhasil masuk ke Dashboard Admin Firebase.');
    }
    return null;
  }

  async function handleLoginGoogleRedirect(): Promise<string | null> {
    setAuthRedirectError(null);
    const result = await signInWithGoogleRedirect();
    return result.error || null;
  }

  async function handleSignOut() {
    if (adminUser) {
      await logSafe('LOGOUT', 'auth', `Keluar dari Dashboard Admin (${adminUser.email})`);
    }
    await signOutAdmin();
    setAdminUser(null);
    setUnauthorizedInfo(null);
    pushToast('info', 'Anda telah keluar dari Dashboard Admin.');
    navigateToPortal();
  }

  async function handleSignOutUnauthorized() {
    await signOutAdmin();
    setUnauthorizedInfo(null);
  }

  async function runCrud(
    actionFn: () => Promise<CmsData>,
    successText: string,
    audit?: {
      action: Parameters<typeof recordActivityLog>[1]['action'];
      entity: string;
      summary: string;
      entityId?: string;
    },
  ) {
    try {
      const next = await actionFn();
      if (audit && adminUser) {
        await logSafe(audit.action, audit.entity, audit.summary, audit.entityId);
        if (canRoleViewLogs(adminUser.role)) {
          setData(await loadCmsData(adminUser.role));
        } else {
          setData(next);
        }
      } else {
        setData(next);
      }
      pushToast('success', successText);
    } catch (err) {
      const msg = extractFriendlyErrorMessage(err, 'Operasi database Firebase Firestore gagal.');
      pushToast('error', msg);
      throw new Error(msg);
    }
  }

  function requireRole(): AdminRole {
    if (!adminUser) {
      throw new Error('Sesi admin tidak aktif. Silakan masuk kembali.');
    }
    return adminUser.role;
  }

  async function handleSaveLink(link: Omit<DynamicLink, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertLink(data.links, link, role),
      link.id ? 'Tautan berhasil diperbarui di Firestore.' : 'Tautan baru ditambahkan ke Firestore.',
      {
        action: link.id ? 'UPDATE' : 'CREATE',
        entity: 'dynamic_links',
        entityId: link.id,
        summary: `${link.id ? 'Memperbarui' : 'Menambahkan'} tautan: ${link.label}`,
      },
    );
  }

  async function handleSwapLinkOrder(linkId: string, direction: 'up' | 'down') {
    const role = requireRole();
    await runCrud(
      () => swapLinkOrder(data.links, linkId, direction, role),
      'Urutan tautan diperbarui di Firestore.',
      {
        action: 'UPDATE',
        entity: 'dynamic_links',
        entityId: linkId,
        summary: `Menukar urutan tautan ke ${direction === 'up' ? 'atas' : 'bawah'}`,
      },
    );
  }

  async function handleDeleteLink(id: string) {
    const role = requireRole();
    const label = data.links.find((l) => l.id === id)?.label || id;
    await runCrud(() => deleteLink(id, role), 'Tautan berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'dynamic_links',
      entityId: id,
      summary: `Menghapus tautan: ${label}`,
    });
  }

  async function handleSaveNews(post: Omit<NewsPost, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertNews(post, role),
      post.id ? 'Berita diperbarui di Firestore.' : 'Berita baru diterbitkan ke Firestore.',
      {
        action: post.id ? 'UPDATE' : 'CREATE',
        entity: 'news_posts',
        entityId: post.id,
        summary: `${post.id ? 'Memperbarui' : 'Menerbitkan'} berita: ${post.title}`,
      },
    );
  }

  async function handleDeleteNews(id: string) {
    const role = requireRole();
    const title = data.news.find((n) => n.id === id)?.title || id;
    await runCrud(() => deleteNews(id, role), 'Berita berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'news_posts',
      entityId: id,
      summary: `Menghapus berita: ${title}`,
    });
  }

  async function handleSaveAgenda(ev: Omit<AgendaEvent, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertAgenda(ev, role),
      ev.id ? 'Agenda diperbarui di Firestore.' : 'Agenda baru ditambahkan ke Firestore.',
      {
        action: ev.id ? 'UPDATE' : 'CREATE',
        entity: 'agenda_events',
        entityId: ev.id,
        summary: `${ev.id ? 'Memperbarui' : 'Menambahkan'} agenda: ${ev.title}`,
      },
    );
  }

  async function handleDeleteAgenda(id: string) {
    const role = requireRole();
    const title = data.agenda.find((a) => a.id === id)?.title || id;
    await runCrud(() => deleteAgenda(id, role), 'Agenda berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'agenda_events',
      entityId: id,
      summary: `Menghapus agenda: ${title}`,
    });
  }

  async function handleSaveGallery(item: Omit<GalleryItem, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertGallery(item, role),
      item.id ? 'Foto galeri diperbarui.' : 'Foto galeri ditambahkan ke Firestore.',
      {
        action: item.id ? 'UPDATE' : 'CREATE',
        entity: 'gallery_items',
        entityId: item.id,
        summary: `${item.id ? 'Memperbarui' : 'Menambahkan'} foto galeri: ${item.title}`,
      },
    );
  }

  async function handleDeleteGallery(id: string) {
    const role = requireRole();
    const title = data.gallery.find((g) => g.id === id)?.title || id;
    await runCrud(() => deleteGallery(id, role), 'Foto galeri dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'gallery_items',
      entityId: id,
      summary: `Menghapus foto galeri: ${title}`,
    });
  }

  async function handleSaveProfile(profile: SchoolProfile) {
    const role = requireRole();
    await runCrud(
      () => saveSchoolProfile(profile, role),
      'Profil sekolah berhasil disimpan ke Firestore.',
      {
        action: 'UPDATE',
        entity: 'school_profile',
        entityId: 'main',
        summary: 'Memperbarui profil, visi-misi, atau info kontak madrasah',
      },
    );
  }

  async function handleSubmitMessage(
    payload: Omit<ContactMessage, 'id' | 'is_read' | 'created_at'>,
  ) {
    try {
      await submitContactMessage(payload);
    } catch (err) {
      throw new Error(extractFriendlyErrorMessage(err, 'Gagal mengirim pesan ke madrasah.'));
    }
  }

  async function handleToggleMessageRead(id: string, isRead: boolean) {
    const role = requireRole();
    try {
      const next = await toggleMessageRead(id, isRead, role);
      setData(next);
    } catch (err) {
      const msg = extractFriendlyErrorMessage(err, 'Gagal memperbarui status pesan.');
      pushToast('error', msg);
      throw new Error(msg);
    }
  }

  async function handleDeleteMessage(id: string) {
    const role = requireRole();
    const subject = data.messages.find((m) => m.id === id)?.subject || id;
    await runCrud(() => deleteMessage(id, role), 'Pesan berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'contact_messages',
      entityId: id,
      summary: `Menghapus pesan: ${subject}`,
    });
  }

  function handleExportBackup(meta?: { fileName: string; itemCount: number }) {
    const desc = meta
      ? `Mengunduh backup JSON "${meta.fileName}" (${meta.itemCount} item)`
      : 'Mengunduh file backup JSON dari Firestore';
    logSafe('BACKUP', 'system', desc).catch(() => {});
    pushToast('success', 'File backup JSON berhasil diunduh.');
  }

  async function handleImportBackup(backup: CmsData) {
    const role = requireRole();
    await runCrud(
      () => restoreBackupData(backup, role),
      'Backup berhasil dipulihkan ke Firestore.',
      {
        action: 'RESTORE',
        entity: 'system',
        summary: `Memulihkan backup JSON (${backup.links.length} tautan, ${backup.news.length} berita, ${backup.agenda.length} agenda)`,
      },
    );
  }

  async function handleRestoreWithOptions(
    backup: CmsData,
    options: BackupRestoreOptions,
  ): Promise<BackupRestoreResult> {
    const role = requireRole();
    const { data: nextData, result } = await restoreBackupWithOptions(backup, role, options);
    setData(nextData);
    await logSafe(
      'RESTORE',
      'system',
      `Restore (${result.mode === 'replace' ? 'Ganti Penuh' : 'Gabung'}) ${result.restoredCount} item` +
        (result.deletedCount > 0 ? `, hapus ${result.deletedCount} data lama` : ''),
    );
    pushToast('success', `Restore selesai (${result.restoredCount} item dipulihkan).`);
    return result;
  }

  async function handleSeedInitialData() {
    const role = requireRole();
    await runCrud(
      () => seedInitialMadrasahData(role),
      'Data awal MTsN 2 Kota Tangerang (10 dokumen) berhasil ditambahkan ke Firestore.',
      {
        action: 'CONFIG',
        entity: 'system',
        summary: 'Mengisi data awal madrasah (profil, tautan, berita, agenda, galeri)',
      },
    );
  }

  async function handleSubmitTestimonial(
    payload: Omit<TestimonialMessage, 'id' | 'is_published' | 'sort_order' | 'created_at' | 'updated_at'>,
  ) {
    try {
      await submitPublicTestimonial(payload);
      pushToast('success', 'Terima kasih! Pesan Anda dikirim dan menunggu persetujuan admin.');
      if (adminUser?.role) {
        const fresh = await loadCmsData(adminUser.role);
        setData(fresh);
      }
    } catch (err) {
      const msg = extractFriendlyErrorMessage(err, 'Gagal mengirim pesan.');
      pushToast('error', msg);
      throw new Error(msg);
    }
  }

  async function handleSaveTestimonial(
    item: Omit<TestimonialMessage, 'created_at' | 'updated_at'>,
  ) {
    const role = requireRole();
    await runCrud(
      () => upsertTestimonial(item, role),
      item.id ? 'Pesan & testimoni diperbarui.' : 'Pesan & testimoni baru ditambahkan.',
      {
        action: item.id ? 'UPDATE' : 'CREATE',
        entity: 'testimonials',
        entityId: item.id || undefined,
        summary: `${item.id ? 'Memperbarui' : 'Menambah'} pesan dari ${item.sender_name}`,
      },
    );
  }

  async function handleToggleTestimonialPublish(id: string, isPublished: boolean) {
    const role = requireRole();
    await runCrud(
      () => toggleTestimonialPublished(id, isPublished, role),
      isPublished ? 'Pesan disetujui & ditayangkan di portal publik.' : 'Pesan disembunyikan dari portal publik.',
      {
        action: isPublished ? 'PUBLISH' : 'UPDATE',
        entity: 'testimonials',
        entityId: id,
        summary: isPublished ? 'Menayangkan pesan testimoni' : 'Menyembunyikan pesan testimoni',
      },
    );
  }

  async function handleDeleteTestimonial(id: string) {
    const role = requireRole();
    await runCrud(
      () => deleteTestimonial(id, role),
      'Pesan & testimoni dihapus.',
      {
        action: 'DELETE',
        entity: 'testimonials',
        entityId: id,
        summary: 'Menghapus pesan testimoni',
      },
    );
  }

  async function handleSaveUserRole(entry: {
    uid: string;
    email: string;
    display_name: string;
    role: AdminRole;
  }) {
    const role = requireRole();
    await runCrud(
      () => upsertUserRole(entry, role),
      `Peran admin ${entry.email} berhasil disimpan.`,
      {
        action: 'UPDATE',
        entity: 'user_roles',
        entityId: entry.uid,
        summary: `Menetapkan peran ${entry.role} untuk ${entry.email}`,
      },
    );
  }

  async function handleDeleteUserRole(uid: string) {
    const role = requireRole();
    const email = data.userRoles?.find((u) => u.uid === uid)?.email || uid;
    await runCrud(() => deleteUserRole(uid, role), `Hak akses ${email} telah dicabut.`, {
      action: 'DELETE',
      entity: 'user_roles',
      entityId: uid,
      summary: `Menghapus hak akses admin: ${email}`,
    });
  }

  async function handleSaveAnnouncement(item: Omit<Announcement, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertAnnouncement(item, role),
      item.id ? 'Pengumuman diperbarui di Firestore.' : 'Pengumuman baru disimpan ke Firestore.',
      {
        action: item.id ? 'UPDATE' : 'CREATE',
        entity: 'announcements',
        entityId: item.id,
        summary: `${item.id ? 'Memperbarui' : 'Menambahkan'} pengumuman: ${item.title}`,
      },
    );
  }

  async function handleDeleteAnnouncement(id: string) {
    const role = requireRole();
    const title = data.announcements.find((a) => a.id === id)?.title || id;
    await runCrud(() => deleteAnnouncement(id, role), 'Pengumuman berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'announcements',
      entityId: id,
      summary: `Menghapus pengumuman: ${title}`,
    });
  }

  async function handleSavePage(item: Omit<WebsitePage, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertPage(item, role),
      item.id ? 'Halaman website diperbarui di Firestore.' : 'Halaman website baru disimpan ke Firestore.',
      {
        action: item.id ? 'UPDATE' : 'CREATE',
        entity: 'website_pages',
        entityId: item.id,
        summary: `${item.id ? 'Memperbarui' : 'Menambahkan'} halaman: ${item.title}`,
      },
    );
  }

  async function handleDeletePage(id: string) {
    const role = requireRole();
    const title = data.pages.find((p) => p.id === id)?.title || id;
    await runCrud(() => deletePage(id, role), 'Halaman website berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'website_pages',
      entityId: id,
      summary: `Menghapus halaman: ${title}`,
    });
  }

  async function handleSaveDocument(item: Omit<DocumentItem, 'id'> & { id?: string }) {
    const role = requireRole();
    await runCrud(
      () => upsertDocument(item, role),
      item.id ? 'Dokumen berhasil diperbarui.' : 'Dokumen baru ditambahkan ke pusat unduhan.',
      {
        action: item.id ? 'UPDATE' : 'CREATE',
        entity: 'documents',
        entityId: item.id,
        summary: `${item.id ? 'Memperbarui' : 'Menambahkan'} dokumen: ${item.title}`,
      },
    );
  }

  async function handleDeleteDocument(id: string) {
    const role = requireRole();
    const title = data.documents.find((d) => d.id === id)?.title || id;
    await runCrud(() => deleteDocument(id, role), 'Dokumen berhasil dihapus dari Firestore.', {
      action: 'DELETE',
      entity: 'documents',
      entityId: id,
      summary: `Menghapus dokumen: ${title}`,
    });
  }

  async function handleSaveSpmb(spmb: SpmbInfo) {
    const role = requireRole();
    await runCrud(
      () => saveSpmbInfo(spmb, role),
      'Informasi SPMB / PPDB berhasil disimpan ke Firestore.',
      {
        action: 'UPDATE',
        entity: 'spmb_info',
        entityId: 'main',
        summary: `Memperbarui informasi SPMB (${spmb.academic_year})`,
      },
    );
  }

  async function handleRefreshMedia() {
    try {
      const assets = await listMediaAssets(60);
      setData((prev) => ({ ...prev, mediaAssets: assets }));
    } catch (err) {
      pushToast('error', extractFriendlyErrorMessage(err, 'Gagal memuat ulang pustaka media.'));
    }
  }

  async function handleDeleteMedia(id: string) {
    requireRole();
    try {
      await deleteMediaAsset(id);
      await logSafe('DELETE', 'media_assets', `Menghapus file media (${id})`, id);
      const assets = await listMediaAssets(60);
      setData((prev) => ({ ...prev, mediaAssets: assets }));
      pushToast('success', 'Aset media berhasil dihapus dari pustaka.');
    } catch (err) {
      const msg = extractFriendlyErrorMessage(err, 'Gagal menghapus aset media.');
      pushToast('error', msg);
      throw new Error(msg);
    }
  }

  async function handleChangeWorkflow(
    collectionName: 'news_posts' | 'announcements' | 'website_pages',
    id: string,
    status: WorkflowStatus,
  ) {
    const role = requireRole();
    const labelMap: Record<WorkflowStatus, string> = {
      draft: 'Draf',
      review: 'Menunggu Review',
      approved: 'Disetujui',
      published: 'Terbit',
    };
    await runCrud(
      () => updateWorkflowStatus(collectionName, id, status, role),
      `Status konten diperbarui menjadi ${labelMap[status]}.`,
      {
        action: status === 'approved' ? 'APPROVE' : status === 'published' ? 'PUBLISH' : 'UPDATE',
        entity: collectionName,
        entityId: id,
        summary: `Mengubah status workflow menjadi ${labelMap[status]}`,
      },
    );
  }

  return (
    <ErrorBoundary>
      {route === 'admin' ? (
        !authReady ? (
          <div className="min-h-screen glass-mesh-bg flex items-center justify-center p-6">
            <div className="glass-panel rounded-2xl px-7 py-5 flex items-center gap-3.5">
              <span className="h-4 w-4 rounded-full border-2 border-[#2563EB]/20 border-t-[#2563EB] animate-spin shrink-0" aria-hidden="true" />
              <p className="text-sm font-medium text-[#334155]">Memeriksa sesi Firebase Authentication...</p>
            </div>
          </div>
        ) : adminUser ? (
          <AdminDashboard
            data={data}
            userId={adminUser.id}
            userEmail={adminUser.email}
            userRole={adminUser.role}
            firebaseMeta={firebaseMeta}
            onViewPortal={navigateToPortal}
            onSignOut={handleSignOut}
            onSaveLink={handleSaveLink}
            onSwapLinkOrder={handleSwapLinkOrder}
            onDeleteLink={handleDeleteLink}
            onSaveNews={handleSaveNews}
            onDeleteNews={handleDeleteNews}
            onSaveAgenda={handleSaveAgenda}
            onDeleteAgenda={handleDeleteAgenda}
            onSaveGallery={handleSaveGallery}
            onDeleteGallery={handleDeleteGallery}
            onSaveAnnouncement={handleSaveAnnouncement}
            onDeleteAnnouncement={handleDeleteAnnouncement}
            onSavePage={handleSavePage}
            onDeletePage={handleDeletePage}
            onSaveDocument={handleSaveDocument}
            onDeleteDocument={handleDeleteDocument}
            onSaveSpmb={handleSaveSpmb}
            onRefreshMedia={handleRefreshMedia}
            onDeleteMedia={handleDeleteMedia}
            onChangeWorkflow={handleChangeWorkflow}
            onSaveProfile={handleSaveProfile}
            onToggleMessageRead={handleToggleMessageRead}
            onDeleteMessage={handleDeleteMessage}
            onSaveTestimonial={handleSaveTestimonial}
            onToggleTestimonialPublish={handleToggleTestimonialPublish}
            onDeleteTestimonial={handleDeleteTestimonial}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onRestoreWithOptions={handleRestoreWithOptions}
            onSeedInitialData={handleSeedInitialData}
            onSaveUserRole={handleSaveUserRole}
            onDeleteUserRole={handleDeleteUserRole}
          />
        ) : (
          <AdminLogin
            schoolName={data.profile.school_name}
            logoUrl={data.profile.logo_url}
            unauthorizedEmail={unauthorizedInfo?.email}
            unauthorizedUid={unauthorizedInfo?.uid}
            initialError={authRedirectError}
            onBackToPortal={navigateToPortal}
            onLoginGoogle={handleLoginGoogle}
            onLoginGoogleRedirect={handleLoginGoogleRedirect}
            onSignOutUnauthorized={handleSignOutUnauthorized}
          />
        )
      ) : (
        <PublicPortal
          data={data}
          loading={loading}
          loadError={loadError}
          onRetryLoad={() => refreshData(adminUser?.role ?? null)}
          onOpenAdmin={navigateToAdmin}
          onSubmitMessage={handleSubmitMessage}
          onSubmitTestimonial={handleSubmitTestimonial}
        />
      )}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full px-4 sm:px-0 pointer-events-none print:hidden"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={`animate-toast-in pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl shadow-[0_12px_32px_rgba(16,43,82,0.12)] border backdrop-blur-sm text-xs font-medium bg-white/95 ${
                toast.type === 'success'
                  ? 'border-[#BFDBFE] text-[#102B52]'
                  : toast.type === 'error'
                    ? 'border-red-200 text-red-800'
                    : 'border-[#E2E8F0] text-[#334155]'
              }`}
            >
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
              ) : toast.type === 'error' ? (
                <XCircle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-[#B38A2E] shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed">{toast.text}</span>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="p-0.5 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </ErrorBoundary>
  );
}
