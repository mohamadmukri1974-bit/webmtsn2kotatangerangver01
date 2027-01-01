import { useState } from 'react';
import { ArrowLeft, Check, Copy, ExternalLink, LogIn, ShieldCheck, UserX } from 'lucide-react';
import { BrandEmblem } from '../common/BrandEmblem';
import { firebaseMeta } from '../../lib/firebase';

interface AdminLoginProps {
  schoolName: string;
  logoUrl?: string;
  unauthorizedEmail?: string | null;
  unauthorizedUid?: string | null;
  initialError?: string | null;
  onBackToPortal: () => void;
  onLoginGoogle: () => Promise<string | null>;
  onLoginGoogleRedirect?: () => Promise<string | null>;
  onSignOutUnauthorized?: () => Promise<void>;
}

export function AdminLogin({
  schoolName,
  logoUrl,
  unauthorizedEmail,
  unauthorizedUid,
  initialError,
  onBackToPortal,
  onLoginGoogle,
  onLoginGoogleRedirect,
  onSignOutUnauthorized,
}: AdminLoginProps) {
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(initialError || null);
  const [copiedHost, setCopiedHost] = useState(false);

  const activeHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const isInsideIframe = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const displayedError = error || initialError || null;
  const isDomainError = Boolean(displayedError && displayedError.includes('unauthorized-domain'));
  const authSettingsUrl = `https://console.firebase.google.com/project/${firebaseMeta.projectId}/authentication/settings`;

  async function handleCopyHost() {
    if (!activeHost) return;
    try {
      await navigator.clipboard.writeText(activeHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      setCopiedHost(false);
    }
  }

  async function handleGoogleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const err = await onLoginGoogle();
      if (err) setError(err);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleRedirectLogin() {
    if (!onLoginGoogleRedirect) return;
    setError(null);
    setRedirecting(true);
    try {
      const err = await onLoginGoogleRedirect();
      if (err) setError(err);
    } finally {
      setRedirecting(false);
    }
  }

  return (
    <div className="min-h-[100dvh] glass-mesh-dark relative overflow-x-clip flex flex-col">
      {/* Ambient glass orbs */}
      <div className="glass-blob absolute -top-24 -left-24 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-[#2563EB]/45" aria-hidden="true" />
      <div className="glass-blob absolute top-1/3 -right-24 h-72 w-72 sm:h-96 sm:w-96 rounded-full bg-[#06B6D4]/35" aria-hidden="true" />
      <div className="glass-blob absolute -bottom-28 left-1/3 h-64 w-64 sm:h-80 sm:w-80 rounded-full bg-[#6941C6]/40" aria-hidden="true" />

      <div className="relative z-10 h-16 bg-white/10 backdrop-blur-xl border-b border-white/15 px-3 sm:px-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToPortal}
          className="inline-flex items-center gap-2 rounded-xl px-3 min-h-[44px] text-sm font-medium text-white/90 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span className="sm:hidden">Kembali</span>
          <span className="hidden sm:inline">Kembali ke Portal Publik</span>
        </button>

        <span className="text-xs font-medium text-slate-200/80 hidden sm:inline">
          CMS Digital · Cloud Firestore
        </span>
      </div>

      <div className="relative z-10 flex-1 flex items-center justify-center p-3.5 sm:p-8 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="animate-modal-in w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 rounded-3xl overflow-hidden border border-white/25 shadow-[0_30px_80px_rgba(6,16,38,0.45)] backdrop-blur-2xl bg-white/10">
          <div className="md:col-span-5 text-white p-6 sm:p-10 flex flex-col justify-between bg-gradient-to-br from-white/10 to-white/[0.03] border-b md:border-b-0 md:border-r border-white/15 relative">
            <div>
              <div className="flex items-center gap-3.5">
                <div className="h-12 w-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-md flex items-center justify-center shrink-0 shadow-lg">
                  <BrandEmblem
                    className="h-8 w-8 shrink-0"
                    variant="gold"
                    logoUrl={logoUrl}
                    alt={schoolName}
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-editorial text-lg font-semibold leading-tight truncate">{schoolName}</p>
                  <p className="text-xs text-[#D6AE54] font-medium mt-0.5">CMS Digital Madrasah</p>
                </div>
              </div>

              <h1 className="mt-10 font-editorial text-2xl sm:text-[1.8rem] font-semibold leading-snug tracking-tight">
                Dashboard Admin Terpadu
              </h1>
              <p className="mt-3 text-sm leading-relaxed text-slate-200/90">
                Kelola berita, pengumuman, halaman website, agenda, galeri, dokumen, serta informasi SPMB secara mandiri dan aman.
              </p>
            </div>

            <div className="mt-10 pt-5 border-t border-white/15 flex items-start gap-2.5 text-xs text-slate-200/85">
              <ShieldCheck className="h-4 w-4 text-[#D6AE54] shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Dilindungi oleh Firebase Authentication (Google Sign-In) dan aturan keamanan RBAC di sisi server.
              </span>
            </div>
          </div>

          <div className="md:col-span-7 p-6 sm:p-11 flex flex-col justify-center bg-white/90 backdrop-blur-xl">
            <h2 className="font-editorial text-2xl sm:text-[1.75rem] font-bold text-[#102B52] tracking-tight">
              Masuk ke CMS Admin
            </h2>
            <p className="mt-2 text-sm text-[#475569] leading-relaxed">
              Gunakan akun Google resmi yang telah terdaftar dalam daftar hak akses administrator madrasah.
            </p>

            {unauthorizedEmail && (
              <div className="mt-6 p-4 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <UserX className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1.5 min-w-0">
                    <p className="font-semibold">Akses Belum Diizinkan</p>
                    <p className="leading-relaxed">
                      Akun <strong>{unauthorizedEmail}</strong> belum terdaftar sebagai admin.
                      {unauthorizedUid && (
                        <>
                          {' '}
                          Berikan UID berikut kepada Super Admin untuk ditambahkan di menu{' '}
                          <em>Firebase &amp; RBAC</em>:
                        </>
                      )}
                    </p>
                    {unauthorizedUid && (
                      <p className="font-mono text-[11px] bg-white border border-amber-200 rounded-xl px-3 py-2 select-all break-all">
                        {unauthorizedUid}
                      </p>
                    )}
                  </div>
                </div>
                {onSignOutUnauthorized && (
                  <button
                    type="button"
                    onClick={onSignOutUnauthorized}
                    className="font-semibold underline text-amber-900 hover:text-[#102B52] transition-colors cursor-pointer"
                  >
                    Keluar dari akun ini &amp; pilih akun Google lain
                  </button>
                )}
              </div>
            )}

            {displayedError && (
              <div className="mt-6 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 leading-relaxed space-y-2.5">
                <p>{displayedError}</p>
                {isDomainError && activeHost && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleCopyHost}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-red-200 px-2.5 py-1.5 font-semibold text-red-900 hover:bg-red-100/60 transition-colors cursor-pointer"
                    >
                      {copiedHost ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedHost ? `Disalin: ${activeHost}` : `Salin "${activeHost}"`}</span>
                    </button>
                    <a
                      href={authSettingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold px-2.5 py-1.5 transition-colors"
                    >
                      <span>Buka Authorized domains</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                )}
              </div>
            )}

            <div className="mt-8 space-y-3">
              <button
                type="button"
                disabled={submitting || redirecting}
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1D4ED8] to-[#6941C6] hover:from-[#1D4ED8] hover:to-[#5B35B2] active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold py-3.5 px-5 shadow-[0_12px_28px_rgba(37,99,235,0.32)] transition-all duration-150 cursor-pointer"
              >
                <LogIn className="h-4 w-4 text-[#F2DFAD]" />
                <span>{submitting ? 'Memverifikasi akun Google...' : 'Masuk dengan Google'}</span>
              </button>
              {!isInsideIframe && onLoginGoogleRedirect && (
                <button
                  type="button"
                  disabled={submitting || redirecting}
                  onClick={handleGoogleRedirectLogin}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] disabled:opacity-60 text-[#334155] text-xs font-semibold py-2.5 px-4 transition-colors cursor-pointer"
                >
                  <span>
                    {redirecting
                      ? 'Mengalihkan ke Google...'
                      : 'Login via Redirect (alternatif HP / bila popup diblokir)'}
                  </span>
                </button>
              )}
              <p className="text-[11px] text-[#64748B] leading-relaxed">
                Autentikasi dikelola penuh oleh Firebase Authentication. Password tidak pernah disimpan di aplikasi ini.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
