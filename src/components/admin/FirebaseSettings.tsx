import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
} from 'lucide-react';
import type { AdminRole, CmsData, FirebaseMeta, MediaAssetItem, UserRoleRecord } from '../../types/cms';
import { validateBackupPayload } from '../../lib/cmsService';
import {
  computeMediaUsageSummary,
  formatBytesHuman,
  formatBytesKb,
  listMediaAssets,
} from '../../lib/mediaService';
import { ROLE_DESCRIPTIONS, ROLE_LABELS, downloadJson } from '../../lib/utils';

interface FirebaseSettingsProps {
  data: CmsData;
  firebaseMeta: FirebaseMeta;
  currentUserId: string;
  canManageConfig: boolean;
  onExportBackup: () => void;
  onImportBackup: (backup: CmsData) => Promise<void>;
  onOpenBackupManager?: () => void;
  onSeedInitialData: () => Promise<void>;
  onSaveUserRole: (entry: {
    uid: string;
    email: string;
    display_name: string;
    role: AdminRole;
  }) => Promise<void>;
  onDeleteUserRole: (uid: string) => Promise<void>;
}

export function FirebaseSettings({
  data,
  firebaseMeta,
  currentUserId,
  canManageConfig,
  onExportBackup,
  onImportBackup,
  onOpenBackupManager,
  onSeedInitialData,
  onSaveUserRole,
  onDeleteUserRole,
}: FirebaseSettingsProps) {
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState<{ ok: boolean; message: string } | null>(null);
  const [seedBusy, setSeedBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Release readiness & media quota monitoring
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [mediaSnapshot, setMediaSnapshot] = useState<MediaAssetItem[] | null>(null);
  const [mediaLoading, setMediaLoading] = useState(false);

  // RBAC User Role Form
  const [roleUid, setRoleUid] = useState('');
  const [roleEmail, setRoleEmail] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleType, setRoleType] = useState<AdminRole>('editor');
  const [roleBusy, setRoleBusy] = useState(false);
  const [roleError, setRoleError] = useState<string | null>(null);
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);

  const userRoles: UserRoleRecord[] = data.userRoles || [];
  const activeHostname = typeof window !== 'undefined' ? window.location.hostname : '';
  const authSettingsUrl = `https://console.firebase.google.com/project/${firebaseMeta.projectId}/authentication/settings`;
  const appCheckConsoleUrl = `https://console.firebase.google.com/project/${firebaseMeta.projectId}/appcheck`;
  const mediaItemsForStats = mediaSnapshot ?? data.mediaAssets ?? [];
  const mediaSummary = computeMediaUsageSummary(mediaItemsForStats);
  const isEmptyDatabase =
    data.links.length === 0 &&
    data.news.length === 0 &&
    data.agenda.length === 0 &&
    data.gallery.length === 0;

  async function handleCopyDomain() {
    if (!activeHostname) return;
    try {
      await navigator.clipboard.writeText(activeHostname);
      setCopiedDomain(true);
      setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      setCopiedDomain(false);
    }
  }

  async function handleRefreshMediaQuota() {
    setMediaLoading(true);
    try {
      const items = await listMediaAssets(100);
      setMediaSnapshot(items);
    } finally {
      setMediaLoading(false);
    }
  }

  function handleDownloadBackup() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`backup-mtsn2-tangerang-${stamp}.json`, {
      app: 'MTsN 2 Kota Tangerang CMS',
      exported_at: new Date().toISOString(),
      source: 'firebase-firestore',
      data: {
        profile: data.profile,
        links: data.links,
        news: data.news,
        announcements: data.announcements,
        agenda: data.agenda,
        gallery: data.gallery,
        pages: data.pages,
        documents: data.documents,
        spmb: data.spmb,
        messages: data.messages,
        activityLogs: data.activityLogs,
      },
    });
    onExportBackup();
  }

  async function handleFileRestore(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreNotice(null);
    setRestoreBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const validated = validateBackupPayload(parsed);
      await onImportBackup(validated);
      setRestoreNotice({
        ok: true,
        message: `Backup berhasil dipulihkan ke Firestore (${validated.links.length} tautan, ${validated.news.length} berita, ${validated.agenda.length} agenda, ${validated.gallery.length} foto).`,
      });
    } catch (err) {
      setRestoreNotice({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal membaca file backup JSON.',
      });
    } finally {
      setRestoreBusy(false);
    }
  }

  async function handleSeed() {
    if (!canManageConfig) return;
    setSeedBusy(true);
    try {
      await onSeedInitialData();
    } finally {
      setSeedBusy(false);
    }
  }

  async function handleRoleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setRoleError(null);
    if (!roleUid.trim() || !roleEmail.trim()) {
      setRoleError('UID Firebase dan email wajib diisi.');
      return;
    }
    setRoleBusy(true);
    try {
      await onSaveUserRole({
        uid: roleUid.trim(),
        email: roleEmail.trim(),
        display_name: roleName.trim(),
        role: roleType,
      });
      setRoleUid('');
      setRoleEmail('');
      setRoleName('');
      setRoleType('editor');
    } catch (err) {
      setRoleError(err instanceof Error ? err.message : 'Gagal menyimpan peran pengguna.');
    } finally {
      setRoleBusy(false);
    }
  }

  async function handleConfirmDeleteRole(uid: string) {
    try {
      await onDeleteUserRole(uid);
      setConfirmDeleteUid(null);
    } catch {
      setConfirmDeleteUid(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
          Firebase Firestore, Hak Akses &amp; Backup Data
        </h2>
        <p className="text-sm text-[#475569] mt-0.5">
          Seluruh data Portal Publik dan CMS Admin tersimpan langsung di Google Cloud Firestore yang dilindungi oleh Firebase Security Rules.
        </p>
      </div>

      {/* Connection Summary (Read-Only, no API keys exposed) */}
      <div className="glass-panel rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0">
              <Database className="h-4 w-4 text-[#2563EB]" />
            </div>
            <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
              Status Koneksi Database
            </h3>
          </div>
          <span className="text-xs font-semibold text-[#2563EB]">
            Cloud Firestore Aktif
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <dt className="text-[#64748B] font-medium">Firebase Project ID</dt>
            <dd className="mt-1.5 font-mono text-[#0F172A] break-all">{firebaseMeta.projectId}</dd>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <dt className="text-[#64748B] font-medium">Firestore Database ID</dt>
            <dd className="mt-1.5 font-mono text-[#0F172A] break-all">{firebaseMeta.databaseId}</dd>
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <dt className="text-[#64748B] font-medium">Auth Domain</dt>
            <dd className="mt-1.5 font-mono text-[#0F172A] break-all">{firebaseMeta.authDomain}</dd>
          </div>
        </dl>

        {canManageConfig && (
          <div className="mt-5 pt-4 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#475569] max-w-xl leading-relaxed">
              {isEmptyDatabase
                ? 'Database masih kosong. Anda dapat mengisi data awal MTsN 2 Kota Tangerang (1 profil, 4 tautan layanan, 2 berita, 2 agenda, dan 1 foto galeri) dalam satu klik.'
                : 'Gunakan tombol berikut hanya jika ingin menimpa dokumen contoh awal (seed-* dan profil utama).'}
            </p>
            <button
              type="button"
              disabled={seedBusy}
              onClick={handleSeed}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2563EB]/35 bg-white text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-50 text-xs font-semibold px-4 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{seedBusy ? 'Menulis ke Firestore...' : 'Isi Data Awal Madrasah'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Pre-Launch Readiness & Quota Monitor */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
                Kesiapan Rilis &amp; Pemantauan Kuota
              </h3>
              <p className="text-xs text-[#64748B]">
                Pemeriksaan otomatis domain login, proteksi spam/App Check, validasi rules, dan pemakaian media Firestore.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={mediaLoading}
            onClick={handleRefreshMediaQuota}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-50 text-[#334155] text-xs font-semibold px-3 py-2 transition-colors cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${mediaLoading ? 'animate-spin' : ''}`} />
            <span>{mediaLoading ? 'Menghitung...' : 'Hitung Ulang Media'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          {/* Authorized Domain Check */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#102B52]">1. Domain Login Admin</span>
              <a
                href={authSettingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
              >
                <span>Buka Console</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <div className="flex items-center gap-2 rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1.5">
              <code className="font-mono text-[11px] text-[#0F172A] truncate flex-1">
                {activeHostname || 'localhost'}
              </code>
              <button
                type="button"
                onClick={handleCopyDomain}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer shrink-0"
              >
                {copiedDomain ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedDomain ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              Pastikan domain aktif (Vercel / .sch.id) terdaftar di <em>Authentication → Settings → Authorized domains</em>.
            </p>
          </div>

          {/* Rules & App Check */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#102B52]">2. Keamanan Rules &amp; App Check</span>
              <span
                className={`text-[11px] font-semibold ${
                  firebaseMeta.appCheckEnabled ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {firebaseMeta.appCheckEnabled ? 'App Check Aktif' : 'Siap Diaktifkan'}
              </span>
            </div>
            <p className="text-[11px] text-[#334155] leading-relaxed">
              Seluruh elemen array <code className="font-mono">missions</code> (0–19) &amp; daftar SPMB sudah tervalidasi di <code className="font-mono">firestore.rules</code>, serta cooldown form publik 20 detik aktif.
            </p>
            {!firebaseMeta.appCheckEnabled && (
              <a
                href={appCheckConsoleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
              >
                <span>Daftar reCAPTCHA v3 (VITE_FIREBASE_APP_CHECK_SITE_KEY)</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>

          {/* Media Quota Monitor */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#102B52]">
                <HardDrive className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>3. Kuota Media Firestore</span>
              </span>
              <span
                className={`text-[11px] font-semibold ${
                  mediaSummary.status === 'high'
                    ? 'text-red-700'
                    : mediaSummary.status === 'warning'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                }`}
              >
                {mediaSummary.usagePct}% ({formatBytesHuman(mediaSummary.totalBytes)})
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E2E8F0] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  mediaSummary.status === 'high'
                    ? 'bg-red-500'
                    : mediaSummary.status === 'warning'
                      ? 'bg-amber-500'
                      : 'bg-[#2563EB]'
                } ${
                  mediaSummary.totalFiles === 0
                    ? 'w-0'
                    : mediaSummary.usagePct >= 95
                      ? 'w-full'
                      : mediaSummary.usagePct >= 80
                        ? 'w-4/5'
                        : mediaSummary.usagePct >= 65
                          ? 'w-2/3'
                          : mediaSummary.usagePct >= 50
                            ? 'w-1/2'
                            : mediaSummary.usagePct >= 35
                              ? 'w-1/3'
                              : mediaSummary.usagePct >= 20
                                ? 'w-1/5'
                                : mediaSummary.usagePct >= 10
                                  ? 'w-[10%]'
                                  : 'w-[4%]'
                }`}
              />
            </div>
            <p className="text-[11px] text-[#64748B] leading-relaxed">
              {mediaSummary.totalFiles} aset base64 (terbesar {formatBytesKb(mediaSummary.largestBytes)}, anggaran lunak 15 MB).{' '}
              {mediaSummary.largeFileCount > 0
                ? `${mediaSummary.largeFileCount} file > 350 KB — pertimbangkan URL Cloud eksternal.`
                : 'Ukuran aset efisien.'}
            </p>
          </div>
        </div>
      </div>

      {/* Backup & Restore Card */}
      <div className="glass-panel rounded-2xl p-6">
        <div className="pb-4 border-b border-[#E2E8F0]">
          <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
            Backup &amp; Pemulihan Data (JSON)
          </h3>
          <p className="text-xs text-[#475569] mt-1">
            Unduh salinan cepat dari Cloud Firestore atau buka halaman Backup &amp; Restore lengkap untuk memilih bagian data, menyertakan media, dan melihat pratinjau sebelum pemulihan.
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {onOpenBackupManager && (
            <button
              type="button"
              onClick={onOpenBackupManager}
              className="inline-flex items-center gap-2 rounded-xl bg-[#102B52] hover:bg-[#163B70] text-white text-sm font-medium px-4 py-2.5 shadow-sm transition-all duration-150 cursor-pointer"
            >
              <Database className="h-4 w-4 text-[#D6AE54]" />
              <span>Buka Pusat Backup &amp; Restore</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] text-white text-sm font-medium px-4 py-2.5 shadow-[0_4px_12px_rgba(37,99,235,0.22)] transition-all duration-150 cursor-pointer"
          >
            <Download className="h-4 w-4 text-[#F2DFAD]" />
            <span>Unduh Backup Cepat</span>
          </button>

          {canManageConfig && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileRestore}
                className="hidden"
              />
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-[#2563EB]/35 bg-white text-[#2563EB] hover:bg-[#EFF6FF] hover:border-[#2563EB] disabled:opacity-50 text-sm font-medium px-4 py-2.5 shadow-[0_1px_2px_rgba(16,43,82,0.04)] transition-all duration-150 cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>{restoreBusy ? 'Memulihkan...' : 'Pulihkan Cepat (JSON)'}</span>
              </button>
            </>
          )}
        </div>

        {restoreNotice && (
          <div
            className={`mt-4 p-3.5 rounded-xl border text-xs leading-relaxed ${
              restoreNotice.ok
                ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {restoreNotice.message}
          </div>
        )}
      </div>

      {/* RBAC User Roles Manager (Super Admin only) */}
      {canManageConfig && (
        <div className="glass-panel rounded-2xl p-6 space-y-6">
          <div className="pb-4 border-b border-[#E2E8F0] flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0 mt-0.5">
              <Shield className="h-4 w-4 text-[#2563EB]" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
                Hak Akses Admin (RBAC)
              </h3>
              <p className="text-xs text-[#475569] mt-1 leading-relaxed">
                Tambahkan UID Firebase Auth pengguna yang diizinkan mengakses Dashboard CMS. Pengguna baru dapat melihat UID-nya pada halaman login setelah mencoba masuk dengan Google.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleRoleSubmit}
            className="grid grid-cols-1 md:grid-cols-12 gap-3.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4"
          >
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                UID Firebase *
              </label>
              <input
                type="text"
                value={roleUid}
                onChange={(e) => setRoleUid(e.target.value)}
                placeholder="Contoh: xYz123AbC..."
                className="w-full rounded-xl border border-[#CBD5E1] bg-white hover:border-[#94A3B8] px-3 py-2 text-xs font-mono transition-all duration-150 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                Email Google *
              </label>
              <input
                type="email"
                value={roleEmail}
                onChange={(e) => setRoleEmail(e.target.value)}
                placeholder="guru@gmail.com"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white hover:border-[#94A3B8] px-3 py-2 text-xs transition-all duration-150 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                Nama Tampilan
              </label>
              <input
                type="text"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                placeholder="Staf Humas"
                className="w-full rounded-xl border border-[#CBD5E1] bg-white hover:border-[#94A3B8] px-3 py-2 text-xs transition-all duration-150 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#334155] mb-1.5">
                Peran
              </label>
              <select
                value={roleType}
                onChange={(e) => setRoleType(e.target.value as AdminRole)}
                className="glass-input w-full rounded-xl px-3 py-2 text-xs"
              >
                <option value="super_admin">Super Admin</option>
                <option value="admin_website">Admin Website</option>
                <option value="editor">Editor Konten</option>
                <option value="kontributor">Kontributor</option>
                <option value="kepala_madrasah">Kepala Madrasah</option>
                <option value="operator">Operator Layanan</option>
              </select>
            </div>
            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={roleBusy}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50 text-white text-xs font-semibold py-2 px-3 min-h-[34px] shadow-sm transition-all duration-150 cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#F2DFAD]" />
                <span>{roleBusy ? 'Menyimpan...' : 'Simpan Peran'}</span>
              </button>
            </div>

            {roleError && (
              <div className="md:col-span-12 rounded-xl text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {roleError}
              </div>
            )}
          </form>

          <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
            <table className="w-full text-left text-xs min-w-[640px]">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569]">
                <tr>
                  <th className="py-3 px-4 font-semibold">Email &amp; Nama</th>
                  <th className="py-3 px-4 font-semibold">UID</th>
                  <th className="py-3 px-4 font-semibold">Peran</th>
                  <th className="py-3 px-4 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {userRoles.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-[#64748B]">
                      Belum ada admin tambahan. Super Admin utama tetap memiliki akses penuh melalui email terverifikasi.
                    </td>
                  </tr>
                ) : (
                  userRoles.map((u) => (
                    <tr key={u.uid} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#0F172A]">{u.email}</p>
                        {u.display_name && <p className="text-[#64748B] mt-0.5">{u.display_name}</p>}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[#475569] break-all">
                        {u.uid}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-[#102B52]">
                        {ROLE_LABELS[u.role]}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {confirmDeleteUid === u.uid ? (
                          <div className="inline-flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => handleConfirmDeleteRole(u.uid)}
                              className="text-red-700 font-semibold hover:underline cursor-pointer"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUid(null)}
                              className="text-[#64748B] hover:underline cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={u.uid === currentUserId}
                            onClick={() => setConfirmDeleteUid(u.uid)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[#64748B] hover:text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:hover:bg-transparent transition-colors cursor-pointer"
                            title={u.uid === currentUserId ? 'Tidak dapat menghapus akun sendiri' : 'Hapus peran'}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Hapus</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70">
            {(
              [
                'super_admin',
                'admin_website',
                'editor',
                'kontributor',
                'kepala_madrasah',
                'operator',
              ] as AdminRole[]
            ).map((r) => (
              <div key={r} className="rounded-xl bg-white/60 border border-slate-200/70 p-3 text-xs">
                <p className="font-semibold text-[#102B52]">{ROLE_LABELS[r]}</p>
                <p className="mt-1 text-[11px] text-[#64748B] leading-relaxed">{ROLE_DESCRIPTIONS[r]}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
