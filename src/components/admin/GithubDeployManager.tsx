import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  Rocket,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { FirebaseMeta } from '../../types/cms';

interface GithubDeployManagerProps {
  firebaseMeta: FirebaseMeta;
}

const STORAGE_KEY_REPO = 'mtsn2_github_repo_url';
const STORAGE_KEY_VERCEL = 'mtsn2_vercel_project_url';

function normalizeSafeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s]+$/i.test(trimmed)) return trimmed;
  return '';
}

function readStored(key: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export function GithubDeployManager({ firebaseMeta }: GithubDeployManagerProps) {
  const [repoUrl, setRepoUrl] = useState<string>(() => readStored(STORAGE_KEY_REPO));
  const [vercelUrl, setVercelUrl] = useState<string>(() => readStored(STORAGE_KEY_VERCEL));
  const [commitMsg, setCommitMsg] = useState('chore: update portal MTsN 2');
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const safeRepoUrl = normalizeSafeHttpsUrl(repoUrl);
  const safeVercelUrl = normalizeSafeHttpsUrl(vercelUrl);
  const activeHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const authSettingsUrl = `https://console.firebase.google.com/project/${firebaseMeta.projectId}/authentication/settings`;

  const sanitizedMsg = commitMsg.replace(/["`$\\]/g, '').trim();
  const autoPushCmd = sanitizedMsg
    ? `npm run push:auto -- "${sanitizedMsg}"`
    : 'npm run push:auto';
  const gitRemoteUrl = safeRepoUrl ? `${safeRepoUrl.replace(/\/+$/, '').replace(/\.git$/i, '')}.git` : 'https://github.com/USERNAME/NAMA-REPO.git';
  const initSetupCmd = `git init\ngit branch -M main\ngit remote add origin ${gitRemoteUrl}\nnpm run push:auto`;

  function handleSaveUrls(e: React.FormEvent) {
    e.preventDefault();
    try {
      window.localStorage.setItem(STORAGE_KEY_REPO, safeRepoUrl);
      window.localStorage.setItem(STORAGE_KEY_VERCEL, safeVercelUrl);
      setRepoUrl(safeRepoUrl);
      setVercelUrl(safeVercelUrl);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2000);
    } catch {
      // Ignore storage errors
    }
  }

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-editorial text-2xl font-semibold text-[#102B52] tracking-tight">
          Push ke GitHub &amp; Deploy Vercel
        </h2>
        <p className="text-sm text-[#475569] mt-0.5">
          Panduan dan perintah cepat satu klik untuk menyinkronkan kode ke GitHub, memicu pengecekan otomatis CI, dan men-deploy ulang ke Vercel dengan aman.
        </p>
      </div>

      {/* Security Notice */}
      <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 flex items-start gap-3 text-xs text-[#1E3A8A]">
        <ShieldCheck className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Demi keamanan, aplikasi web di browser <strong>tidak menyimpan token atau password GitHub</strong>. Untuk mendorong perubahan langsung dari workspace ini, gunakan tombol <strong>GitHub</strong> pada panel/chat AI Studio. Untuk push dari komputer lokal, gunakan perintah otomatis <code className="font-mono font-semibold">npm run push:auto</code> di bawah.
        </p>
      </div>

      {/* Quick Repository & Deployment Links */}
      <form onSubmit={handleSaveUrls} className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-[#E2E8F0]">
          <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0">
            <GitBranch className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
              Tautan Repositori &amp; Hosting (Disimpan Lokal di Browser)
            </h3>
            <p className="text-xs text-[#64748B]">
              Masukkan URL HTTPS repositori GitHub dan proyek Vercel Anda untuk akses cepat (tidak mengubah database Firestore).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">URL Repositori GitHub</label>
            <input
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/username/mtsn2-kota-tangerang"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">URL Proyek / Dashboard Vercel</label>
            <input
              type="url"
              value={vercelUrl}
              onChange={(e) => setVercelUrl(e.target.value)}
              placeholder="https://vercel.com/username/mtsn2-kota-tangerang"
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold px-4 py-2.5 transition-colors cursor-pointer"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
            <span>{savedNotice ? 'Tersimpan' : 'Simpan Tautan'}</span>
          </button>

          {safeRepoUrl && (
            <a
              href={safeRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#102B52] text-xs font-semibold px-4 py-2.5 transition-colors"
            >
              <span>Buka GitHub</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          {safeVercelUrl && (
            <a
              href={safeVercelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#102B52] text-xs font-semibold px-4 py-2.5 transition-colors"
            >
              <span>Buka Vercel</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}

          <a
            href={authSettingsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#102B52] text-xs font-semibold px-4 py-2.5 transition-colors"
          >
            <span>Authorized Domains Firebase</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </form>

      {/* Auto-Push Commands */}
      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-[#E2E8F0]">
          <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0">
            <Terminal className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div>
            <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
              Perintah Auto-Push GitHub (Lokal)
            </h3>
            <p className="text-xs text-[#64748B]">
              Menjalankan cek TypeScript, validasi <code className="font-mono">firestore.rules</code>, build produksi, proteksi file <code className="font-mono">.env</code>, lalu commit &amp; push otomatis ke branch <code className="font-mono">main</code>.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#334155]">Pesan Commit</label>
            <input
              type="text"
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="contoh: update banner spmb"
              maxLength={100}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-xs focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 focus:outline-none"
            />
          </div>

          <div className="rounded-xl bg-[#0F172A] text-slate-100 p-4 flex items-center justify-between gap-3">
            <code className="font-mono text-xs break-all">{autoPushCmd}</code>
            <button
              type="button"
              onClick={() => handleCopy('push', autoPushCmd)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-3 py-1.5 shrink-0 cursor-pointer transition-colors"
            >
              {copiedKey === 'push' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'push' ? 'Disalin' : 'Salin'}</span>
            </button>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#334155]">Setup Awal (bila folder lokal belum terhubung Git)</p>
            <button
              type="button"
              onClick={() => handleCopy('init', initSetupCmd)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
            >
              {copiedKey === 'init' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copiedKey === 'init' ? 'Disalin' : 'Salin Semua'}</span>
            </button>
          </div>
          <pre className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 font-mono text-[11px] text-[#0F172A] overflow-x-auto leading-relaxed">
            {initSetupCmd}
          </pre>
        </div>
      </div>

      {/* Deployment Checklist */}
      <div className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex items-center gap-3 pb-3 border-b border-[#E2E8F0]">
          <div className="h-9 w-9 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] flex items-center justify-center shrink-0">
            <Rocket className="h-4 w-4 text-[#2563EB]" />
          </div>
          <h3 className="font-editorial text-lg font-semibold text-[#102B52]">
            Checklist Sinkronisasi &amp; Deploy Produksi
          </h3>
        </div>

        <ul className="space-y-2.5 text-xs text-[#334155] leading-relaxed">
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>CI GitHub Actions siap:</strong> File <code className="font-mono">.github/workflows/ci.yml</code> otomatis mengecek TypeScript, <code className="font-mono">firestore.rules</code>, dan build setiap kali ada push ke branch <code className="font-mono">main</code>.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              <strong>Konfigurasi Vercel siap:</strong> <code className="font-mono">vercel.json</code> sudah menyertakan rewrite SPA dan header <code className="font-mono">Cross-Origin-Opener-Policy: same-origin-allow-popups</code> agar popup login Google lancar.
            </span>
          </li>
          <li className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
              <span>
                <strong>Authorized domains:</strong> Pastikan domain aktif (<code className="font-mono">{activeHost || 'localhost'}</code>) serta domain Vercel/<code className="font-mono">.sch.id</code> sudah terdaftar di Firebase Console.
              </span>
            </div>
            {activeHost && (
              <button
                type="button"
                onClick={() => handleCopy('host', activeHost)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-semibold text-[#102B52] shrink-0 cursor-pointer"
              >
                {copiedKey === 'host' ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedKey === 'host' ? 'Disalin' : 'Salin Domain'}</span>
              </button>
            )}
          </li>
        </ul>
      </div>
    </div>
  );
}
