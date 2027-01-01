import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Download,
  FileJson,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  BackupHistoryEntry,
  BackupInspection,
  BackupRestoreMode,
  BackupRestoreOptions,
  BackupRestoreResult,
  BackupScopeKey,
  CmsData,
} from '../../types/cms';
import {
  DEFAULT_BACKUP_SCOPES,
  buildBackupEnvelope,
  inspectBackupPayload,
} from '../../lib/cmsService';
import { downloadJson, formatDateId } from '../../lib/utils';

const HISTORY_STORAGE_KEY = 'mtsn2_cms_backup_history_v1';

const SCOPE_META: Array<{ key: BackupScopeKey; label: string; desc: string }> = [
  { key: 'profile', label: 'Profil & Identitas', desc: 'Logo, teks Layer 1, footer, kontak & medsos' },
  { key: 'links', label: 'Menu & Tautan Dinamis', desc: 'Navbar, layanan cepat & tautan footer' },
  { key: 'news', label: 'Berita & Artikel', desc: 'Judul, konten, status publikasi & SEO' },
  { key: 'announcements', label: 'Pengumuman Resmi', desc: 'Prioritas, masa berlaku & lampiran' },
  { key: 'agenda', label: 'Agenda Sekolah', desc: 'Jadwal kegiatan, lokasi & status' },
  { key: 'gallery', label: 'Galeri Media', desc: 'Foto, album & tautan video YouTube' },
  { key: 'pages', label: 'Halaman Website', desc: 'Program unggulan & halaman informasi' },
  { key: 'documents', label: 'Dokumen Download', desc: 'Arsip surat edaran & formulir' },
  { key: 'spmb', label: 'Informasi SPMB', desc: 'Syarat, jadwal, alur & tautan daftar' },
  { key: 'testimonials', label: 'Pesan & Testimoni', desc: 'Pesan alumni, siswa, rating & lampiran karya' },
  { key: 'mediaAssets', label: 'File Media Terunggah', desc: 'Foto internal (media://) — ukuran file lebih besar' },
];

interface BackupRestoreManagerProps {
  data: CmsData;
  canRestore: boolean;
  onExportBackup: (meta?: { fileName: string; itemCount: number }) => void;
  onRestoreWithOptions: (
    backup: CmsData,
    options: BackupRestoreOptions,
  ) => Promise<BackupRestoreResult>;
}

function readBackupHistory(): BackupHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

function saveBackupHistory(entries: BackupHistoryEntry[]) {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, 10)));
  } catch {
    // Ignore quota errors
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestoreManager({
  data,
  canRestore,
  onExportBackup,
  onRestoreWithOptions,
}: BackupRestoreManagerProps) {
  // Export state
  const [exportScopes, setExportScopes] = useState<BackupScopeKey[]>([...DEFAULT_BACKUP_SCOPES]);
  const [includeMessages, setIncludeMessages] = useState(false);
  const [includeLogs, setIncludeLogs] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportNotice, setExportNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Restore state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [selectedFileSize, setSelectedFileSize] = useState(0);
  const [inspection, setInspection] = useState<BackupInspection | null>(null);
  const [restoreScopes, setRestoreScopes] = useState<BackupScopeKey[]>([]);
  const [restoreMode, setRestoreMode] = useState<BackupRestoreMode>('merge');
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<{ ok: boolean; message: string } | null>(null);

  // Local history metadata only (never stores full database dumps)
  const [history, setHistory] = useState<BackupHistoryEntry[]>([]);

  useEffect(() => {
    setHistory(readBackupHistory());
  }, []);

  const liveCounts = useMemo<Record<BackupScopeKey | 'messages' | 'activityLogs', number>>(
    () => ({
      profile: data.profile?.school_name ? 1 : 0,
      links: data.links.length,
      news: data.news.length,
      announcements: data.announcements.length,
      agenda: data.agenda.length,
      gallery: data.gallery.length,
      pages: data.pages.length,
      documents: data.documents.length,
      spmb: data.spmb?.title ? 1 : 0,
      testimonials: (data.testimonials || []).length,
      mediaAssets: data.mediaAssets.length,
      messages: data.messages.length,
      activityLogs: data.activityLogs.length,
    }),
    [data],
  );

  const totalLiveDocs = useMemo(
    () =>
      liveCounts.profile +
      liveCounts.links +
      liveCounts.news +
      liveCounts.announcements +
      liveCounts.agenda +
      liveCounts.gallery +
      liveCounts.pages +
      liveCounts.documents +
      liveCounts.spmb +
      liveCounts.mediaAssets,
    [liveCounts],
  );

  const lastBackup = useMemo(
    () => history.find((h) => h.type === 'backup') || null,
    [history],
  );

  const selectedExportCount = useMemo(() => {
    const scopeSum = exportScopes.reduce((sum, key) => sum + liveCounts[key], 0);
    return (
      scopeSum +
      (includeMessages ? liveCounts.messages : 0) +
      (includeLogs ? liveCounts.activityLogs : 0)
    );
  }, [exportScopes, includeMessages, includeLogs, liveCounts]);

  function pushHistory(entry: Omit<BackupHistoryEntry, 'id' | 'createdAt'>) {
    const next: BackupHistoryEntry[] = [
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      },
      ...history,
    ].slice(0, 10);
    setHistory(next);
    saveBackupHistory(next);
  }

  function toggleExportScope(key: BackupScopeKey) {
    setExportScopes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function toggleRestoreScope(key: BackupScopeKey) {
    setRestoreScopes((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  async function handleExport(overrideScopes?: BackupScopeKey[], labelPrefix?: string) {
    const scopes = overrideScopes ?? exportScopes;
    if (scopes.length === 0) {
      setExportNotice({ ok: false, message: 'Pilih minimal satu bagian data untuk di-backup.' });
      return;
    }
    setExportBusy(true);
    setExportNotice(null);
    try {
      const envelope = await buildBackupEnvelope(data, scopes, {
        includeMessages: overrideScopes ? false : includeMessages,
        includeLogs: overrideScopes ? false : includeLogs,
      });
      const now = new Date();
      const stamp = `${now.toISOString().slice(0, 10)}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      const prefix = labelPrefix || 'backup-mtsn2-tangerang';
      const fileName = `${prefix}-${stamp}.json`;
      downloadJson(fileName, envelope);

      const totalCount = Object.values(envelope.counts).reduce((a, b) => a + b, 0);
      pushHistory({ type: 'backup', fileName, itemCount: totalCount });
      onExportBackup({ fileName, itemCount: totalCount });
      setExportNotice({
        ok: true,
        message: `Backup "${fileName}" berhasil diunduh (${totalCount} item${scopes.includes('mediaAssets') ? `, termasuk ${envelope.counts.mediaAssets} media` : ''}).`,
      });
    } catch (err) {
      setExportNotice({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal membuat file backup JSON.',
      });
    } finally {
      setExportBusy(false);
    }
  }

  async function parseSelectedFile(file: File) {
    setRestoreNotice(null);
    setInspection(null);
    setConfirmReplace(false);
    setSelectedFileName(file.name);
    setSelectedFileSize(file.size);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const result = inspectBackupPayload(parsed);
      setInspection(result);

      const availableScopes = SCOPE_META.map((s) => s.key).filter(
        (key) => result.counts[key] > 0,
      );
      setRestoreScopes(availableScopes);
    } catch (err) {
      setSelectedFileName('');
      setSelectedFileSize(0);
      setRestoreNotice({
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : 'File tidak valid atau rusak. Pastikan Anda memilih file backup .json.',
      });
    }
  }

  function handleFileInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void parseSelectedFile(file);
    }
  }

  function handleClearSelectedFile() {
    setInspection(null);
    setSelectedFileName('');
    setSelectedFileSize(0);
    setRestoreScopes([]);
    setConfirmReplace(false);
    setRestoreMode('merge');
  }

  async function handleExecuteRestore() {
    if (!inspection || !canRestore) return;
    if (restoreScopes.length === 0) {
      setRestoreNotice({ ok: false, message: 'Pilih minimal satu bagian data untuk dipulihkan.' });
      return;
    }
    if (restoreMode === 'replace' && !confirmReplace) {
      setRestoreNotice({
        ok: false,
        message: 'Centang kotak konfirmasi sebelum menjalankan mode Ganti Data Penuh.',
      });
      return;
    }

    setRestoreBusy(true);
    setRestoreNotice(null);
    setProgress({ done: 0, total: 1, label: 'Menyiapkan proses pemulihan...' });
    try {
      const res = await onRestoreWithOptions(inspection.data, {
        scopes: restoreScopes,
        mode: restoreMode,
        onProgress: (done, total, label) => setProgress({ done, total, label }),
      });

      const parts = [`${res.restoredCount} item berhasil dipulihkan`];
      if (res.deletedCount > 0) parts.push(`${res.deletedCount} data lama dihapus`);
      if (res.skippedMediaCount > 0) parts.push(`${res.skippedMediaCount} media dilewati/sudah ada`);

      pushHistory({
        type: 'restore',
        fileName: selectedFileName || 'backup.json',
        mode: res.mode,
        itemCount: res.restoredCount,
      });

      setRestoreNotice({
        ok: true,
        message: `Pemulihan selesai: ${parts.join(', ')}.`,
      });
      handleClearSelectedFile();
    } catch (err) {
      setRestoreNotice({
        ok: false,
        message: err instanceof Error ? err.message : 'Gagal memulihkan data backup ke Firestore.',
      });
    } finally {
      setRestoreBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
            Backup &amp; Restore Database
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Cadangkan seluruh konten portal ke file JSON dan pulihkan kapan saja dengan aman ke Cloud Firestore.
          </p>
        </div>
        <div className="text-xs text-[#64748B] flex items-center gap-1.5 shrink-0">
          <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>
            {lastBackup
              ? `Backup terakhir: ${formatDateId(lastBackup.createdAt)}`
              : 'Belum ada riwayat backup di perangkat ini'}
          </span>
        </div>
      </div>

      {/* Live Database Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Total Dokumen Konten</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#102B52] tabular-nums">
            {totalLiveDocs}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Berita &amp; Pengumuman</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#2563EB] tabular-nums">
            {liveCounts.news + liveCounts.announcements}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Halaman &amp; Tautan</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#6941C6] tabular-nums">
            {liveCounts.pages + liveCounts.links}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-[11px] font-medium text-[#64748B]">Agenda, Galeri &amp; Dokumen</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#102B52] tabular-nums">
            {liveCounts.agenda + liveCounts.gallery + liveCounts.documents}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4 col-span-2 sm:col-span-1">
          <p className="text-[11px] font-medium text-[#64748B]">Media Terunggah</p>
          <p className="mt-1 font-editorial text-2xl font-bold text-[#0891B2] tabular-nums">
            {liveCounts.mediaAssets}
          </p>
        </div>
      </div>

      {/* SECTION 1: BACKUP / EXPORT */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200/80">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#2563EB] to-[#06B6D4] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Download className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
                1. Buat &amp; Unduh Backup (Export JSON)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Pilih bagian data yang ingin disimpan ke perangkat Anda sebagai file arsip `.json`.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setExportScopes(SCOPE_META.map((s) => s.key))}
              className="rounded-lg border border-slate-200 bg-white/80 hover:bg-white px-3 py-1.5 text-xs font-medium text-[#334155] cursor-pointer"
            >
              Pilih Semua
            </button>
            <button
              type="button"
              onClick={() => setExportScopes([...DEFAULT_BACKUP_SCOPES])}
              className="rounded-lg border border-slate-200 bg-white/80 hover:bg-white px-3 py-1.5 text-xs font-medium text-[#334155] cursor-pointer"
            >
              Hanya Konten
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {SCOPE_META.map((scope) => {
            const checked = exportScopes.includes(scope.key);
            return (
              <label
                key={scope.key}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-all min-h-[58px] ${
                  checked
                    ? 'bg-[#EFF6FF]/85 border-[#2563EB]/45 text-[#102B52]'
                    : 'bg-white/60 border-slate-200/80 text-[#475569] hover:bg-white/90'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleExportScope(scope.key)}
                  className="mt-1 h-4 w-4 rounded accent-[#2563EB] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{scope.label}</span>
                    <span className="font-mono text-[11px] text-[#64748B] tabular-nums shrink-0">
                      {liveCounts[scope.key]}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#64748B] mt-0.5 line-clamp-1">{scope.desc}</p>
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 border-t border-slate-200/70 text-xs text-[#475569]">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeMessages}
              onChange={(e) => setIncludeMessages(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2563EB]"
            />
            <span>Sertakan Arsip Pesan Masuk ({liveCounts.messages})</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={includeLogs}
              onChange={(e) => setIncludeLogs(e.target.checked)}
              className="h-4 w-4 rounded accent-[#2563EB]"
            />
            <span>Sertakan Log Aktivitas ({liveCounts.activityLogs})</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
          <p className="text-xs text-[#64748B]">
            Total item dipilih: <strong className="text-[#102B52] tabular-nums">{selectedExportCount}</strong> dokumen.
            {exportScopes.includes('mediaAssets') && ' Menyertakan gambar terunggah dapat memperbesar ukuran file.'}
          </p>
          <button
            type="button"
            disabled={exportBusy || exportScopes.length === 0}
            onClick={() => handleExport()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-sm font-semibold px-5 min-h-[44px] shadow-[0_6px_18px_rgba(37,99,235,0.28)] transition-all cursor-pointer shrink-0"
          >
            <Download className="h-4 w-4 text-[#F2DFAD]" />
            <span>{exportBusy ? 'Menyiapkan File...' : 'Unduh Backup JSON'}</span>
          </button>
        </div>

        {exportNotice && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs leading-relaxed ${
              exportNotice.ok
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                : 'bg-red-50/90 border-red-200 text-red-800'
            }`}
          >
            {exportNotice.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span>{exportNotice.message}</span>
          </div>
        )}
      </div>

      {/* SECTION 2: RESTORE / IMPORT */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start gap-3 pb-4 border-b border-slate-200/80">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#102B52] to-[#6941C6] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Upload className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
              2. Pulihkan Data (Restore dari File JSON)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Unggah file backup `.json` untuk melihat pratinjau isi terlebih dahulu sebelum menulis ke Firestore.
            </p>
          </div>
        </div>

        {!canRestore ? (
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/85 p-4 text-xs text-amber-950">
            <ShieldCheck className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Akun Anda dapat mengunduh backup untuk arsip, tetapi proses <strong>Restore ke database</strong> hanya diizinkan untuk peran <strong>Super Admin</strong> atau <strong>Admin Website</strong>.
            </p>
          </div>
        ) : (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileInputChange}
              className="hidden"
            />

            {!inspection ? (
              <button
                type="button"
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void parseSelectedFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`w-full rounded-2xl border-2 border-dashed p-8 text-center transition-all cursor-pointer ${
                  dragActive
                    ? 'border-[#2563EB] bg-[#EFF6FF]/90'
                    : 'border-slate-300 bg-white/55 hover:border-[#2563EB]/60 hover:bg-white/85'
                }`}
              >
                <FileJson className="h-10 w-10 mx-auto text-[#2563EB]/85" />
                <p className="mt-3 text-sm font-semibold text-[#102B52]">
                  Ketuk untuk Memilih File Backup JSON
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  atau seret &amp; lepas file `.json` ke area ini. Data tidak akan langsung diubah sebelum Anda mengonfirmasi.
                </p>
              </button>
            ) : (
              <div className="space-y-5">
                {/* File Summary Header */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/75 p-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <Archive className="h-5 w-5 text-[#2563EB] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#102B52] truncate">
                        {selectedFileName}
                      </p>
                      <p className="text-xs text-[#475569] mt-0.5">
                        Ukuran {formatBytes(selectedFileSize)} · Versi v{inspection.version}
                        {inspection.exportedAt && ` · Dibuat ${formatDateId(inspection.exportedAt)}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={restoreBusy}
                    onClick={handleClearSelectedFile}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 min-h-[38px] text-xs font-medium text-[#334155] hover:bg-slate-50 cursor-pointer shrink-0"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>Ganti File</span>
                  </button>
                </div>

                {/* Warnings */}
                {inspection.warnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 space-y-1.5 text-xs text-amber-950">
                    {inspection.warnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Select Sections to Restore */}
                <div>
                  <p className="text-xs font-semibold text-[#334155] mb-2.5">
                    Pilih bagian yang ingin dipulihkan dari file ini:
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {SCOPE_META.map((scope) => {
                      const fileCount = inspection.counts[scope.key];
                      const disabled = fileCount === 0;
                      const checked = restoreScopes.includes(scope.key) && !disabled;
                      return (
                        <label
                          key={scope.key}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-xs transition-all min-h-[48px] ${
                            disabled
                              ? 'border-slate-200 bg-slate-100/60 text-slate-400 cursor-not-allowed'
                              : checked
                                ? 'border-[#2563EB]/45 bg-[#EFF6FF]/85 text-[#102B52] cursor-pointer'
                                : 'border-slate-200 bg-white/70 text-[#475569] cursor-pointer hover:bg-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={disabled}
                              checked={checked}
                              onChange={() => toggleRestoreScope(scope.key)}
                              className="h-4 w-4 rounded accent-[#2563EB] shrink-0"
                            />
                            <span className="font-semibold truncate">{scope.label}</span>
                          </span>
                          <span className="font-mono text-[11px] tabular-nums shrink-0">
                            {fileCount} item
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {/* Restore Mode Selector */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${
                      restoreMode === 'merge'
                        ? 'border-[#2563EB] bg-[#EFF6FF]/80'
                        : 'border-slate-200 bg-white/60 hover:bg-white/90'
                    }`}
                  >
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'merge'}
                      onChange={() => {
                        setRestoreMode('merge');
                        setConfirmReplace(false);
                      }}
                      className="mt-1 h-4 w-4 accent-[#2563EB] shrink-0"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-[#102B52]">Gabung &amp; Perbarui (Disarankan)</p>
                      <p className="text-[#475569] mt-1 leading-relaxed">
                        Menambahkan item baru dan memperbarui item dengan ID sama tanpa menghapus data lain yang sudah ada.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-all ${
                      restoreMode === 'replace'
                        ? 'border-red-400 bg-red-50/75'
                        : 'border-slate-200 bg-white/60 hover:bg-white/90'
                    }`}
                  >
                    <input
                      type="radio"
                      name="restoreMode"
                      checked={restoreMode === 'replace'}
                      onChange={() => setRestoreMode('replace')}
                      className="mt-1 h-4 w-4 accent-red-600 shrink-0"
                    />
                    <div className="text-xs">
                      <p className="font-bold text-red-900">Pulihkan Penuh / Ganti Data</p>
                      <p className="text-red-800/85 mt-1 leading-relaxed">
                        Menghapus item lama pada bagian yang dipilih jika tidak ada di file backup. Akun admin, pesan &amp; log tetap aman.
                      </p>
                    </div>
                  </label>
                </div>

                {restoreMode === 'replace' && (
                  <label className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/85 p-3.5 text-xs text-red-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmReplace}
                      onChange={(e) => setConfirmReplace(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded accent-red-600 shrink-0"
                    />
                    <span className="leading-relaxed">
                      Saya memahami bahwa data yang tidak tercantum di file backup pada bagian yang dipilih akan <strong>dihapus permanen</strong> dari Firestore.
                    </span>
                  </label>
                )}

                {/* Progress Bar */}
                {progress && (
                  <div className="rounded-xl border border-[#BFDBFE] bg-white/90 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium text-[#102B52]">
                      <span className="flex items-center gap-2">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                        <span>{progress.label}</span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {Math.round((progress.done / Math.max(1, progress.total)) * 100)}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#2563EB] to-[#06B6D4] transition-all duration-200"
                        style={{
                          width: `${Math.min(100, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-slate-200/70">
                  <button
                    type="button"
                    disabled={exportBusy || restoreBusy}
                    onClick={() => handleExport([...DEFAULT_BACKUP_SCOPES], 'backup-pengaman')}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#2563EB]/30 bg-white hover:bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold px-4 min-h-[44px] transition-colors cursor-pointer"
                  >
                    <HardDrive className="h-4 w-4" />
                    <span>Unduh Backup Pengaman Dulu</span>
                  </button>

                  <button
                    type="button"
                    disabled={
                      restoreBusy ||
                      restoreScopes.length === 0 ||
                      (restoreMode === 'replace' && !confirmReplace)
                    }
                    onClick={handleExecuteRestore}
                    className={`inline-flex items-center justify-center gap-2 rounded-xl text-white text-sm font-semibold px-6 min-h-[44px] shadow-md disabled:opacity-50 transition-all cursor-pointer ${
                      restoreMode === 'replace'
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-[#102B52] hover:bg-[#163B70]'
                    }`}
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {restoreBusy
                        ? 'Memulihkan Database...'
                        : restoreMode === 'replace'
                          ? 'Jalankan Ganti Data Penuh'
                          : 'Mulai Pulihkan Data'}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {restoreNotice && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-xs leading-relaxed ${
              restoreNotice.ok
                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-900'
                : 'bg-red-50/90 border-red-200 text-red-800'
            }`}
          >
            {restoreNotice.ok ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span>{restoreNotice.message}</span>
          </div>
        )}
      </div>

      {/* SECTION 3: LOCAL BACKUP HISTORY */}
      <div className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-200/80">
          <div>
            <h3 className="font-editorial text-base font-semibold text-[#102B52]">
              Riwayat Backup &amp; Restore (Perangkat Ini)
            </h3>
            <p className="text-[11px] text-[#64748B] mt-0.5">
              Catatan waktu 10 aktivitas ekspor/pemulihan terakhir di browser ini.
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                saveBackupHistory([]);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-[#64748B] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#64748B]">
            Belum ada aktivitas backup atau restore yang tercatat pada perangkat ini.
          </p>
        ) : (
          <ul className="divide-y divide-slate-200/70">
            {history.map((item) => (
              <li
                key={item.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 text-xs"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                      item.type === 'backup'
                        ? 'bg-blue-100 text-[#1D4ED8]'
                        : 'bg-purple-100 text-[#6941C6]'
                    }`}
                  >
                    {item.type === 'backup'
                      ? 'Backup'
                      : item.mode === 'replace'
                        ? 'Restore Penuh'
                        : 'Restore Gabung'}
                  </span>
                  <span className="font-medium text-[#0F172A] truncate">{item.fileName}</span>
                </div>
                <div className="text-[11px] text-[#64748B] tabular-nums shrink-0">
                  {item.itemCount} item · {new Date(item.createdAt).toLocaleString('id-ID')}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
