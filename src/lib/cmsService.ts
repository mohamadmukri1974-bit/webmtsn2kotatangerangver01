import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  ActivityLog,
  AdminRole,
  AgendaEvent,
  Announcement,
  BackupInspection,
  BackupRestoreOptions,
  BackupRestoreResult,
  BackupScopeKey,
  CmsData,
  ContactMessage,
  DocumentItem,
  DynamicLink,
  GalleryItem,
  MediaAssetItem,
  NewsPost,
  SchoolProfile,
  SpmbBannerFit,
  SpmbBannerLayout,
  SpmbInfo,
  TestimonialMessage,
  UserRoleRecord,
  WebsitePage,
  WorkflowStatus,
} from '../types/cms';
import {
  auth,
  db,
  extractFriendlyErrorMessage,
  handleFirestoreError,
  OperationType,
} from './firebase';
import { listMediaAssets } from './mediaService';
import {
  clampHeroSubtitleScale,
  clampHeroTitleScale,
  clampPortalTextScale,
  sanitizeHeroBoolean,
  sanitizeHeroContentWidth,
  sanitizeHeroLayout,
  sanitizeHeroLetterSpacing,
  sanitizeHeroLineHeight,
  sanitizeHeroTextAlign,
  sanitizePortalFont,
  sanitizePortalHeadingAlign,
} from './typography';
import {
  EMPTY_CMS_DATA,
  EMPTY_PROFILE,
  EMPTY_SPMB,
  INITIAL_SEED_AGENDA,
  INITIAL_SEED_GALLERY,
  INITIAL_SEED_LINKS,
  INITIAL_SEED_NEWS,
  INITIAL_SEED_PROFILE,
} from './seedData';
import {
  generateId,
  isValidHttpOrRelativeUrl,
  isValidImageRef,
  normalizeExternalImageUrl,
  slugify,
} from './utils';

const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'mohamadmukri1974@gmail.com';
const MAX_ITEMS = 100;
const MAX_LOGS = 100;

export interface AdminUserState {
  id: string;
  email: string;
  displayName: string;
  role: AdminRole;
}

export interface AuthSessionResult {
  user: User | null;
  admin: AdminUserState | null;
  unauthorizedEmail?: string;
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return '';
}

function clampString(value: unknown, max: number): string {
  return String(value ?? '').trim().slice(0, max);
}

function normalizeAbsoluteUrl(raw: string): string {
  if (raw.startsWith('/') || raw.startsWith('#') || raw.startsWith('media://')) {
    return raw;
  }
  try {
    return new URL(raw).toString();
  } catch {
    return raw;
  }
}

function sanitizeOptionalUrlForWrite(raw: string): string {
  const normalized = normalizeExternalImageUrl(String(raw ?? '')).url;
  const trimmed = clampString(normalized, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) {
    throw new Error('URL tidak boleh diawali "//".');
  }
  if (!isValidHttpOrRelativeUrl(trimmed)) {
    throw new Error('URL tidak valid atau menggunakan skema yang tidak diizinkan.');
  }
  const encoded = normalizeAbsoluteUrl(trimmed);
  if (encoded.length > 500) {
    throw new Error('URL terlalu panjang (maksimal 500 karakter).');
  }
  return encoded;
}

function sanitizeRequiredUrlForWrite(raw: string, label: string): string {
  const trimmed = sanitizeOptionalUrlForWrite(raw);
  if (!trimmed) {
    throw new Error(`${label} wajib diisi.`);
  }
  return trimmed;
}

function sanitizeOptionalImageUrlForWrite(raw: string): string {
  const normalized = normalizeExternalImageUrl(String(raw ?? '')).url;
  const trimmed = clampString(normalized, 500);
  if (!trimmed) return '';
  if (trimmed.startsWith('//')) {
    throw new Error('URL gambar tidak boleh diawali "//".');
  }
  if (!isValidImageRef(trimmed)) {
    throw new Error('URL gambar tidak valid atau menggunakan skema yang tidak diizinkan.');
  }
  const encoded = normalizeAbsoluteUrl(trimmed);
  if (encoded.length > 500) {
    throw new Error('URL gambar terlalu panjang (maksimal 500 karakter).');
  }
  return encoded;
}

function sanitizeRequiredImageUrlForWrite(raw: string, label: string): string {
  const trimmed = sanitizeOptionalImageUrlForWrite(raw);
  if (!trimmed) {
    throw new Error(`${label} wajib diisi.`);
  }
  return trimmed;
}

function sanitizeId(raw: string | undefined, prefix: string): string {
  const candidate = (raw || '').trim();
  if (candidate && candidate.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(candidate)) {
    return candidate;
  }
  return generateId(prefix);
}

function isValidEmailFormat(email: string): boolean {
  return email.length >= 3 && email.length <= 150 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
}

function sanitizeSlug(raw: string, titleFallback: string): string {
  const cleaned = slugify(raw || titleFallback || 'berita')
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 200);
  return cleaned || `berita-${Date.now()}`;
}

// ---------- Firebase Auth & Zero-Trust RBAC ----------

const VALID_ROLES: AdminRole[] = [
  'super_admin',
  'admin_website',
  'editor',
  'kontributor',
  'kepala_madrasah',
  'operator',
];

export function canRoleEditContent(role: AdminRole | null): boolean {
  return role === 'super_admin' || role === 'admin_website' || role === 'editor';
}

export function canRoleEditSiteConfig(role: AdminRole | null): boolean {
  return role === 'super_admin' || role === 'admin_website';
}

export function canRoleManageMessages(role: AdminRole | null): boolean {
  return role === 'super_admin' || role === 'admin_website' || role === 'operator';
}

export function canRoleViewDrafts(role: AdminRole | null): boolean {
  return (
    role === 'super_admin' ||
    role === 'admin_website' ||
    role === 'editor' ||
    role === 'kontributor' ||
    role === 'kepala_madrasah'
  );
}

export function canRoleViewLogs(role: AdminRole | null): boolean {
  return role === 'super_admin' || role === 'admin_website' || role === 'kepala_madrasah';
}

export async function resolveAdminRole(user: User): Promise<AdminRole | null> {
  if (!user.email || !user.emailVerified) {
    return null;
  }
  if (user.email.toLowerCase() === BOOTSTRAPPED_SUPER_ADMIN_EMAIL.toLowerCase()) {
    return 'super_admin';
  }
  const path = `user_roles/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'user_roles', user.uid));
    if (!snap.exists()) return null;
    const role = snap.data().role;
    if (VALID_ROLES.includes(role as AdminRole)) {
      return role as AdminRole;
    }
    return null;
  } catch (error) {
    console.warn(`Gagal memeriksa peran di ${path}:`, error);
    return null;
  }
}

export function subscribeAuthChanges(
  onChange: (session: AuthSessionResult) => void,
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      onChange({ user: null, admin: null });
      return;
    }
    const role = await resolveAdminRole(user);
    if (!role) {
      onChange({
        user,
        admin: null,
        unauthorizedEmail: user.email || user.uid,
      });
      return;
    }
    onChange({
      user,
      admin: {
        id: user.uid,
        email: user.email || '',
        displayName: user.displayName || user.email || 'Admin',
        role,
      },
    });
  });
}

function mapGoogleAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
  const combined = `${code} ${msg}`;
  const host = typeof window !== 'undefined' ? window.location.hostname : 'domain-ini';

  if (combined.includes('popup-closed-by-user')) {
    return 'Jendela login Google ditutup sebelum proses selesai. Coba lagi atau gunakan tombol "Login via Redirect" di bawah.';
  }
  if (combined.includes('cancelled-popup-request')) {
    return 'Permintaan login Google dibatalkan karena ada jendela login lain yang masih terbuka. Tutup popup lain lalu coba lagi.';
  }
  if (combined.includes('popup-blocked')) {
    return `Popup login Google diblokir oleh browser (${code || 'auth/popup-blocked'}). Izinkan popup untuk "${host}" atau gunakan tombol "Login via Redirect" di bawah.`;
  }
  if (combined.includes('unauthorized-domain')) {
    return `Domain "${host}" belum terdaftar di Authorized domains Firebase (${code || 'auth/unauthorized-domain'}). Tambahkan "${host}" di Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (combined.includes('operation-not-allowed')) {
    return `Provider Google Sign-In belum aktif di Firebase Authentication (${code || 'auth/operation-not-allowed'}). Aktifkan Google di Firebase Console → Authentication → Sign-in method.`;
  }
  if (combined.includes('network-request-failed')) {
    return `Koneksi ke server Google Sign-In gagal (${code || 'auth/network-request-failed'}). Periksa jaringan internet, VPN, atau pemblokir iklan di browser Anda.`;
  }
  const friendly = extractFriendlyErrorMessage(err, 'Gagal masuk dengan Firebase Auth.');
  return code ? `${friendly} (Kode: ${code})` : friendly;
}

async function finalizeGoogleUser(user: User): Promise<{
  admin?: AdminUserState;
  unauthorizedEmail?: string;
  uid?: string;
  error?: string;
}> {
  if (!user.email) {
    await signOut(auth);
    return { error: 'Akun Google tidak memiliki alamat email yang valid.' };
  }
  const role = await resolveAdminRole(user);
  if (!role) {
    return {
      unauthorizedEmail: user.email,
      uid: user.uid,
      error: `Akun ${user.email} (UID: ${user.uid}) belum terdaftar dalam daftar admin MTsN 2 Kota Tangerang. Minta Super Admin menambahkan UID tersebut di menu Pengaturan Firebase.`,
    };
  }
  return {
    admin: {
      id: user.uid,
      email: user.email,
      displayName: user.displayName || user.email,
      role,
    },
  };
}

export async function signInWithGoogle(): Promise<{
  admin?: AdminUserState;
  unauthorizedEmail?: string;
  uid?: string;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return await finalizeGoogleUser(cred.user);
  } catch (err) {
    return { error: mapGoogleAuthError(err) };
  }
}

export async function signInWithGoogleRedirect(): Promise<{ error?: string }> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithRedirect(auth, provider);
    return {};
  } catch (err) {
    return { error: mapGoogleAuthError(err) };
  }
}

export async function consumeGoogleRedirectResult(): Promise<{
  admin?: AdminUserState;
  unauthorizedEmail?: string;
  uid?: string;
  error?: string;
}> {
  try {
    const cred = await getRedirectResult(auth);
    if (!cred?.user) return {};
    return await finalizeGoogleUser(cred.user);
  } catch (err) {
    return { error: mapGoogleAuthError(err) };
  }
}

export async function signOutAdmin(): Promise<void> {
  await signOut(auth);
}

// ---------- Load All CMS Data Strictly From Firestore ----------

export async function loadCmsData(role: AdminRole | null = null): Promise<CmsData> {
  const canViewDrafts = canRoleViewDrafts(role);
  const canViewMessages = canRoleManageMessages(role);
  const canViewLogs = canRoleViewLogs(role);
  const canViewRoles = role === 'super_admin';

  // Fetch public profile document
  let profileData: SchoolProfile = EMPTY_CMS_DATA.profile;
  try {
    const profileSnap = await getDoc(doc(db, 'school_profile', 'main'));
    if (profileSnap.exists()) {
      const raw = profileSnap.data();
      profileData = {
        ...EMPTY_PROFILE,
        ...(raw as Partial<SchoolProfile>),
        id: 'main',
        missions: Array.isArray(raw.missions) ? raw.missions.map(String) : [],
        updated_at: toIsoString(raw.updated_at),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'school_profile/main');
  }

  // Dynamic Links
  let links: DynamicLink[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'dynamic_links'), limit(MAX_ITEMS))
      : query(collection(db, 'dynamic_links'), where('is_active', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    links = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          label: String(raw.label || ''),
          url: String(raw.url || ''),
          description: String(raw.description || ''),
          icon: (raw.icon || 'external-link') as DynamicLink['icon'],
          location: (raw.location || 'service_card') as DynamicLink['location'],
          sort_order: Number(raw.sort_order ?? 1),
          open_new_tab: Boolean(raw.open_new_tab),
          is_active: Boolean(raw.is_active),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'dynamic_links');
  }

  // News Posts
  let news: NewsPost[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'news_posts'), limit(MAX_ITEMS))
      : query(collection(db, 'news_posts'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    news = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          slug: String(raw.slug || d.id),
          category: (raw.category || 'Pengumuman') as NewsPost['category'],
          excerpt: String(raw.excerpt || ''),
          content: String(raw.content || ''),
          image_url: String(raw.image_url || ''),
          author: String(raw.author || ''),
          published_at: String(raw.published_at || ''),
          is_featured: Boolean(raw.is_featured),
          is_published: Boolean(raw.is_published),
          workflow_status: (raw.workflow_status || (raw.is_published ? 'published' : 'draft')) as WorkflowStatus,
          seo_title: String(raw.seo_title || ''),
          meta_description: String(raw.meta_description || ''),
          scheduled_at: String(raw.scheduled_at || ''),
          author_uid: String(raw.author_uid || ''),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'news_posts');
  }

  // Announcements
  let announcements: Announcement[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'announcements'), limit(MAX_ITEMS))
      : query(collection(db, 'announcements'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    announcements = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          summary: String(raw.summary || ''),
          content: String(raw.content || ''),
          priority: (raw.priority || 'normal') as Announcement['priority'],
          published_at: String(raw.published_at || ''),
          valid_until: String(raw.valid_until || ''),
          attachment_url: String(raw.attachment_url || ''),
          is_published: Boolean(raw.is_published),
          workflow_status: (raw.workflow_status || (raw.is_published ? 'published' : 'draft')) as WorkflowStatus,
          author_uid: String(raw.author_uid || ''),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }

  // Agenda Events
  let agenda: AgendaEvent[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'agenda_events'), limit(MAX_ITEMS))
      : query(collection(db, 'agenda_events'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    agenda = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          event_date: String(raw.event_date || ''),
          time_range: String(raw.time_range || ''),
          location: String(raw.location || ''),
          category: (raw.category || 'Akademik') as AgendaEvent['category'],
          description: String(raw.description || ''),
          is_published: Boolean(raw.is_published),
          event_status: (raw.event_status || 'upcoming') as AgendaEvent['event_status'],
          image_url: String(raw.image_url || ''),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => a.event_date.localeCompare(b.event_date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'agenda_events');
  }

  // Gallery Items
  let gallery: GalleryItem[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'gallery_items'), limit(MAX_ITEMS))
      : query(collection(db, 'gallery_items'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    gallery = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          category: (raw.category || 'Kegiatan') as GalleryItem['category'],
          image_url: String(raw.image_url || ''),
          caption: String(raw.caption || ''),
          taken_date: String(raw.taken_date || ''),
          is_published: Boolean(raw.is_published),
          media_type: (raw.media_type || 'image') as GalleryItem['media_type'],
          video_url: String(raw.video_url || ''),
          album: String(raw.album || ''),
          sort_order: Number(raw.sort_order ?? 0),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => b.taken_date.localeCompare(a.taken_date));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gallery_items');
  }

  // Website Pages (dynamic no-code pages)
  let pages: WebsitePage[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'website_pages'), limit(MAX_ITEMS))
      : query(collection(db, 'website_pages'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    pages = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          slug: String(raw.slug || d.id),
          summary: String(raw.summary || ''),
          content: String(raw.content || ''),
          image_url: String(raw.image_url || ''),
          seo_title: String(raw.seo_title || ''),
          meta_description: String(raw.meta_description || ''),
          sort_order: Number(raw.sort_order ?? 1),
          is_published: Boolean(raw.is_published),
          workflow_status: (raw.workflow_status || (raw.is_published ? 'published' : 'draft')) as WorkflowStatus,
          author_uid: String(raw.author_uid || ''),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'website_pages');
  }

  // Downloadable Documents
  let documents: DocumentItem[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'documents'), limit(MAX_ITEMS))
      : query(collection(db, 'documents'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    documents = snap.docs
      .map((d) => {
        const raw = d.data();
        return {
          id: d.id,
          title: String(raw.title || ''),
          category: (raw.category || 'Surat Edaran') as DocumentItem['category'],
          description: String(raw.description || ''),
          file_url: String(raw.file_url || ''),
          file_size_label: String(raw.file_size_label || ''),
          published_at: String(raw.published_at || ''),
          is_published: Boolean(raw.is_published),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => b.published_at.localeCompare(a.published_at));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'documents');
  }

  // SPMB Info (single doc: main)
  let spmb: SpmbInfo = EMPTY_SPMB;
  try {
    const spmbSnap = await getDoc(doc(db, 'spmb_info', 'main'));
    if (spmbSnap.exists()) {
      const raw = spmbSnap.data();
      spmb = {
        ...EMPTY_SPMB,
        ...(raw as Partial<SpmbInfo>),
        id: 'main',
        banner_transparent_bg: Boolean(raw.banner_transparent_bg),
        banner_fit:
          raw.banner_fit === 'contain' || raw.banner_fit === 'cover' ? raw.banner_fit : 'auto',
        banner_width_pct:
          typeof raw.banner_width_pct === 'number'
            ? Math.min(100, Math.max(40, Math.round(raw.banner_width_pct)))
            : 100,
        banner_max_height:
          typeof raw.banner_max_height === 'number'
            ? Math.min(900, Math.max(0, Math.round(raw.banner_max_height)))
            : 0,
        banner_layout:
          raw.banner_layout === 'compact' || raw.banner_layout === 'wide'
            ? raw.banner_layout
            : 'balanced',
        section_bg_opacity:
          typeof raw.section_bg_opacity === 'number'
            ? Math.min(100, Math.max(0, Math.round(raw.section_bg_opacity)))
            : 100,
        requirements: Array.isArray(raw.requirements) ? raw.requirements.map(String) : [],
        schedule_items: Array.isArray(raw.schedule_items) ? raw.schedule_items.map(String) : [],
        flow_steps: Array.isArray(raw.flow_steps) ? raw.flow_steps.map(String) : [],
        updated_at: toIsoString(raw.updated_at),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'spmb_info/main');
  }

  // Media Library Assets (admin content roles only)
  let mediaAssets: MediaAssetItem[] = [];
  if (canViewDrafts) {
    try {
      mediaAssets = await listMediaAssets(60);
    } catch {
      mediaAssets = [];
    }
  }

  // Messages (PII isolated to super_admin, admin_website & operator)
  let messages: ContactMessage[] = [];
  if (canViewMessages) {
    try {
      const snap = await getDocs(query(collection(db, 'contact_messages'), limit(MAX_ITEMS)));
      messages = snap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            sender_name: String(raw.sender_name || ''),
            sender_email: String(raw.sender_email || ''),
            sender_phone: String(raw.sender_phone || ''),
            subject: String(raw.subject || ''),
            message: String(raw.message || ''),
            is_read: Boolean(raw.is_read),
            created_at: toIsoString(raw.created_at),
            updated_at: toIsoString(raw.updated_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'contact_messages');
    }
  }

  // Activity Logs (super_admin, admin_website, kepala_madrasah)
  let activityLogs: ActivityLog[] = [];
  if (canViewLogs) {
    try {
      const logSnap = await getDocs(query(collection(db, 'activity_logs'), limit(MAX_LOGS)));
      activityLogs = logSnap.docs
        .map((d) => {
          const raw = d.data();
          return {
            id: d.id,
            actor_uid: String(raw.actor_uid || ''),
            actor_email: String(raw.actor_email || ''),
            actor_role: (raw.actor_role || 'operator') as AdminRole,
            action: (raw.action || 'UPDATE') as ActivityLog['action'],
            entity: String(raw.entity || ''),
            entity_id: String(raw.entity_id || ''),
            summary: String(raw.summary || ''),
            created_at: toIsoString(raw.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'activity_logs');
    }
  }

  // User Roles (super_admin only)
  let userRoles: UserRoleRecord[] = [];
  if (canViewRoles) {
    try {
      const roleSnap = await getDocs(query(collection(db, 'user_roles'), limit(MAX_ITEMS)));
      userRoles = roleSnap.docs
        .map((d) => {
          const raw = d.data();
          return {
            uid: d.id,
            email: String(raw.email || ''),
            display_name: String(raw.display_name || ''),
            role: (raw.role || 'operator') as AdminRole,
            created_at: toIsoString(raw.created_at),
            updated_at: toIsoString(raw.updated_at),
          };
        })
        .sort((a, b) => a.email.localeCompare(b.email));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'user_roles');
    }
  }

  // Testimonials / Pesan, Kesan & Karya (public sees published only; draft viewers see all)
  let testimonials: TestimonialMessage[] = [];
  try {
    const q = canViewDrafts
      ? query(collection(db, 'testimonials'), limit(MAX_ITEMS))
      : query(collection(db, 'testimonials'), where('is_published', '==', true), limit(MAX_ITEMS));
    const snap = await getDocs(q);
    testimonials = snap.docs
      .map((d) => {
        const raw = d.data();
        const rawAttachments = Array.isArray(raw.attachment_urls)
          ? raw.attachment_urls.map((u) => String(u || '').trim()).filter(Boolean).slice(0, 6)
          : [];
        return {
          id: d.id,
          sender_name: String(raw.sender_name || ''),
          sender_role: String(raw.sender_role || ''),
          group_label: String(raw.group_label || 'Alumni'),
          rating: Math.min(5, Math.max(1, Math.round(Number(raw.rating) || 5))),
          message: String(raw.message || ''),
          avatar_url: String(raw.avatar_url || ''),
          attachment_urls: rawAttachments,
          is_published: Boolean(raw.is_published),
          sort_order: Number(raw.sort_order ?? 0),
          created_at: toIsoString(raw.created_at),
          updated_at: toIsoString(raw.updated_at),
        };
      })
      .sort((a, b) => {
        if (a.sort_order !== b.sort_order) return a.sort_order - b.sort_order;
        return b.created_at.localeCompare(a.created_at);
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'testimonials');
  }

  return {
    profile: profileData,
    links,
    news,
    announcements,
    agenda,
    gallery,
    pages,
    documents,
    spmb,
    mediaAssets,
    messages,
    testimonials,
    activityLogs,
    userRoles,
  };
}

// ---------- Activity Audit Log ----------

export async function recordActivityLog(
  actor: AdminUserState,
  entry: Omit<ActivityLog, 'id' | 'actor_uid' | 'actor_email' | 'actor_role' | 'created_at'>,
): Promise<void> {
  const id = sanitizeId(undefined, 'log');
  const path = `activity_logs/${id}`;
  try {
    await setDoc(doc(db, 'activity_logs', id), {
      actor_uid: actor.id,
      actor_email: actor.email,
      actor_role: actor.role,
      action: entry.action,
      entity: clampString(entry.entity, 80),
      entity_id: clampString(entry.entity_id || '', 128),
      summary: clampString(entry.summary, 400),
      created_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ---------- CRUD: Dynamic Links ----------

export function findDuplicateLink(
  links: DynamicLink[],
  candidate: { id?: string; label: string; location: DynamicLink['location'] },
): boolean {
  const normLabel = candidate.label.trim().toLowerCase();
  return links.some(
    (item) =>
      item.id !== candidate.id &&
      item.location === candidate.location &&
      item.label.trim().toLowerCase() === normLabel,
  );
}

export async function upsertLink(
  currentLinks: DynamicLink[],
  link: Omit<DynamicLink, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const cleanUrl = sanitizeRequiredUrlForWrite(link.url, 'URL tujuan');
  const cleanLabel = clampString(link.label, 80);
  if (!cleanLabel) throw new Error('Label menu wajib diisi.');
  if (findDuplicateLink(currentLinks, { ...link, label: cleanLabel })) {
    throw new Error(
      `Tautan dengan label "${cleanLabel}" sudah ada pada lokasi yang sama. Gunakan label berbeda.`,
    );
  }

  const sortOrder = Math.max(0, Math.min(10000, Number(link.sort_order) || 0));
  const payloadBase = {
    label: cleanLabel,
    url: cleanUrl,
    description: clampString(link.description, 240),
    icon: link.icon,
    location: link.location,
    sort_order: sortOrder,
    open_new_tab: Boolean(link.open_new_tab),
    is_active: Boolean(link.is_active),
    updated_at: serverTimestamp(),
  };

  if (link.id) {
    const path = `dynamic_links/${link.id}`;
    try {
      await updateDoc(doc(db, 'dynamic_links', link.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'link');
    const path = `dynamic_links/${id}`;
    try {
      await setDoc(doc(db, 'dynamic_links', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function swapLinkOrder(
  currentLinks: DynamicLink[],
  linkId: string,
  direction: 'up' | 'down',
  role: AdminRole,
): Promise<CmsData> {
  const target = currentLinks.find((l) => l.id === linkId);
  if (!target) return loadCmsData(role);

  const siblings = currentLinks
    .filter((l) => l.location === target.location)
    .sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));

  const idx = siblings.findIndex((l) => l.id === linkId);
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return loadCmsData(role);

  const normalized = siblings.map((item, position) => ({
    ...item,
    sort_order: position + 1,
  }));
  const temp = normalized[idx].sort_order;
  normalized[idx].sort_order = normalized[swapIdx].sort_order;
  normalized[swapIdx].sort_order = temp;

  const updates = normalized.filter((item) => {
    const original = siblings.find((s) => s.id === item.id);
    return original && original.sort_order !== item.sort_order;
  });

  if (updates.length > 0) {
    try {
      const batch = writeBatch(db);
      for (const u of updates) {
        batch.update(doc(db, 'dynamic_links', u.id), {
          sort_order: u.sort_order,
          updated_at: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'dynamic_links');
    }
  }

  return loadCmsData(role);
}

export async function deleteLink(id: string, role: AdminRole): Promise<CmsData> {
  const path = `dynamic_links/${id}`;
  try {
    await deleteDoc(doc(db, 'dynamic_links', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: News Posts ----------

export async function upsertNews(
  post: Omit<NewsPost, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(post.title, 200);
  const content = clampString(post.content, 25000);
  if (!title || !content) throw new Error('Judul dan isi berita wajib diisi.');

  const isContributor = role === 'kontributor';
  const workflowStatus: WorkflowStatus = isContributor
    ? post.workflow_status === 'review'
      ? 'review'
      : 'draft'
    : post.workflow_status || (post.is_published ? 'published' : 'draft');
  const isPublished = isContributor ? false : workflowStatus === 'published' ? true : Boolean(post.is_published);

  const payloadBase = {
    title,
    slug: sanitizeSlug(post.slug, title),
    category: post.category,
    excerpt: clampString(post.excerpt, 500),
    content,
    image_url: sanitizeOptionalImageUrlForWrite(post.image_url),
    author: clampString(post.author || 'Humas MTsN 2', 120),
    published_at: clampString(post.published_at || new Date().toISOString().slice(0, 10), 40),
    is_featured: Boolean(post.is_featured),
    is_published: isPublished,
    workflow_status: workflowStatus,
    seo_title: clampString(post.seo_title || '', 160),
    meta_description: clampString(post.meta_description || '', 320),
    scheduled_at: clampString(post.scheduled_at || '', 40),
    author_uid: clampString(post.author_uid || auth.currentUser?.uid || '', 128),
    updated_at: serverTimestamp(),
  };

  if (post.id) {
    const path = `news_posts/${post.id}`;
    try {
      await updateDoc(doc(db, 'news_posts', post.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'news');
    const path = `news_posts/${id}`;
    try {
      await setDoc(doc(db, 'news_posts', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deleteNews(id: string, role: AdminRole): Promise<CmsData> {
  const path = `news_posts/${id}`;
  try {
    await deleteDoc(doc(db, 'news_posts', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: Agenda Events ----------

export async function upsertAgenda(
  event: Omit<AgendaEvent, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(event.title, 180);
  if (!title) throw new Error('Judul agenda wajib diisi.');

  const payloadBase = {
    title,
    event_date: clampString(event.event_date || new Date().toISOString().slice(0, 10), 40),
    time_range: clampString(event.time_range, 80),
    location: clampString(event.location, 180),
    category: event.category,
    description: clampString(event.description, 2000),
    is_published: Boolean(event.is_published),
    event_status: event.event_status || 'upcoming',
    image_url: sanitizeOptionalImageUrlForWrite(event.image_url || ''),
    updated_at: serverTimestamp(),
  };

  if (event.id) {
    const path = `agenda_events/${event.id}`;
    try {
      await updateDoc(doc(db, 'agenda_events', event.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'agenda');
    const path = `agenda_events/${id}`;
    try {
      await setDoc(doc(db, 'agenda_events', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deleteAgenda(id: string, role: AdminRole): Promise<CmsData> {
  const path = `agenda_events/${id}`;
  try {
    await deleteDoc(doc(db, 'agenda_events', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: Gallery Items ----------

export async function upsertGallery(
  item: Omit<GalleryItem, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(item.title, 160);
  if (!title) throw new Error('Judul foto galeri wajib diisi.');

  const payloadBase = {
    title,
    category: item.category,
    image_url: sanitizeRequiredImageUrlForWrite(item.image_url, 'URL foto galeri'),
    caption: clampString(item.caption, 600),
    taken_date: clampString(item.taken_date || new Date().toISOString().slice(0, 10), 40),
    is_published: Boolean(item.is_published),
    media_type: item.media_type || 'image',
    video_url: sanitizeOptionalUrlForWrite(item.video_url || ''),
    album: clampString(item.album || '', 80),
    sort_order: Math.max(0, Math.min(10000, Number(item.sort_order) || 0)),
    updated_at: serverTimestamp(),
  };

  if (item.id) {
    const path = `gallery_items/${item.id}`;
    try {
      await updateDoc(doc(db, 'gallery_items', item.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'gallery');
    const path = `gallery_items/${id}`;
    try {
      await setDoc(doc(db, 'gallery_items', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deleteGallery(id: string, role: AdminRole): Promise<CmsData> {
  const path = `gallery_items/${id}`;
  try {
    await deleteDoc(doc(db, 'gallery_items', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: Announcements ----------

export async function upsertAnnouncement(
  item: Omit<Announcement, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(item.title, 200);
  const content = clampString(item.content, 15000);
  if (!title || !content) throw new Error('Judul dan isi pengumuman wajib diisi.');

  const isContributor = role === 'kontributor';
  const workflowStatus: WorkflowStatus = isContributor
    ? item.workflow_status === 'review'
      ? 'review'
      : 'draft'
    : item.workflow_status || (item.is_published ? 'published' : 'draft');
  const isPublished = isContributor ? false : workflowStatus === 'published' ? true : Boolean(item.is_published);

  const payloadBase = {
    title,
    summary: clampString(item.summary, 500),
    content,
    priority: item.priority || 'normal',
    published_at: clampString(item.published_at || new Date().toISOString().slice(0, 10), 40),
    valid_until: clampString(item.valid_until || '', 40),
    attachment_url: sanitizeOptionalUrlForWrite(item.attachment_url || ''),
    is_published: isPublished,
    workflow_status: workflowStatus,
    author_uid: clampString(item.author_uid || auth.currentUser?.uid || '', 128),
    updated_at: serverTimestamp(),
  };

  if (item.id) {
    const path = `announcements/${item.id}`;
    try {
      await updateDoc(doc(db, 'announcements', item.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'ann');
    const path = `announcements/${id}`;
    try {
      await setDoc(doc(db, 'announcements', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deleteAnnouncement(id: string, role: AdminRole): Promise<CmsData> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: Website Pages (No-Code Builder) ----------

export async function upsertPage(
  page: Omit<WebsitePage, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(page.title, 160);
  const content = clampString(page.content, 25000);
  if (!title || !content) throw new Error('Judul dan konten halaman wajib diisi.');

  const isContributor = role === 'kontributor';
  const workflowStatus: WorkflowStatus = isContributor
    ? page.workflow_status === 'review'
      ? 'review'
      : 'draft'
    : page.workflow_status || (page.is_published ? 'published' : 'draft');
  const isPublished = isContributor ? false : workflowStatus === 'published' ? true : Boolean(page.is_published);

  const payloadBase = {
    title,
    slug: sanitizeSlug(page.slug, title).slice(0, 160),
    summary: clampString(page.summary, 400),
    content,
    image_url: sanitizeOptionalImageUrlForWrite(page.image_url || ''),
    seo_title: clampString(page.seo_title || '', 160),
    meta_description: clampString(page.meta_description || '', 320),
    sort_order: Math.max(0, Math.min(10000, Number(page.sort_order) || 1)),
    is_published: isPublished,
    workflow_status: workflowStatus,
    author_uid: clampString(page.author_uid || auth.currentUser?.uid || '', 128),
    updated_at: serverTimestamp(),
  };

  if (page.id) {
    const path = `website_pages/${page.id}`;
    try {
      await updateDoc(doc(db, 'website_pages', page.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'page');
    const path = `website_pages/${id}`;
    try {
      await setDoc(doc(db, 'website_pages', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deletePage(id: string, role: AdminRole): Promise<CmsData> {
  const path = `website_pages/${id}`;
  try {
    await deleteDoc(doc(db, 'website_pages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- CRUD: Downloadable Documents ----------

export async function upsertDocument(
  item: Omit<DocumentItem, 'id'> & { id?: string },
  role: AdminRole,
): Promise<CmsData> {
  const title = clampString(item.title, 180);
  if (!title) throw new Error('Judul dokumen wajib diisi.');

  const payloadBase = {
    title,
    category: item.category || 'Surat Edaran',
    description: clampString(item.description, 500),
    file_url: sanitizeRequiredUrlForWrite(item.file_url, 'URL file dokumen'),
    file_size_label: clampString(item.file_size_label || '', 40),
    published_at: clampString(item.published_at || new Date().toISOString().slice(0, 10), 40),
    is_published: Boolean(item.is_published),
    updated_at: serverTimestamp(),
  };

  if (item.id) {
    const path = `documents/${item.id}`;
    try {
      await updateDoc(doc(db, 'documents', item.id), payloadBase);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  } else {
    const id = sanitizeId(undefined, 'doc');
    const path = `documents/${id}`;
    try {
      await setDoc(doc(db, 'documents', id), {
        ...payloadBase,
        created_at: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }
  return loadCmsData(role);
}

export async function deleteDocument(id: string, role: AdminRole): Promise<CmsData> {
  const path = `documents/${id}`;
  try {
    await deleteDoc(doc(db, 'documents', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- SPMB Info (single doc: main) ----------

function sanitizeSpmbPayload(info: SpmbInfo) {
  const bannerFit: SpmbBannerFit =
    info.banner_fit === 'contain' || info.banner_fit === 'cover' ? info.banner_fit : 'auto';
  const bannerLayout: SpmbBannerLayout =
    info.banner_layout === 'compact' || info.banner_layout === 'wide'
      ? info.banner_layout
      : 'balanced';
  const bannerWidthPct =
    typeof info.banner_width_pct === 'number' && Number.isFinite(info.banner_width_pct)
      ? Math.min(100, Math.max(40, Math.round(info.banner_width_pct)))
      : 100;
  const bannerMaxHeight =
    typeof info.banner_max_height === 'number' && Number.isFinite(info.banner_max_height)
      ? Math.min(900, Math.max(0, Math.round(info.banner_max_height)))
      : 0;
  const sectionBgOpacity =
    typeof info.section_bg_opacity === 'number' && Number.isFinite(info.section_bg_opacity)
      ? Math.min(100, Math.max(0, Math.round(info.section_bg_opacity)))
      : 100;

  return {
    id: 'main',
    is_active: Boolean(info.is_active),
    academic_year: clampString(info.academic_year || '2026/2027', 40),
    title: clampString(info.title, 160) || 'Informasi SPMB MTsN 2 Kota Tangerang',
    subtitle: clampString(info.subtitle, 400),
    banner_url: sanitizeOptionalImageUrlForWrite(info.banner_url || ''),
    banner_transparent_bg: Boolean(info.banner_transparent_bg),
    banner_fit: bannerFit,
    banner_width_pct: bannerWidthPct,
    banner_max_height: bannerMaxHeight,
    banner_layout: bannerLayout,
    section_bg_opacity: sectionBgOpacity,
    overview: clampString(info.overview, 4000),
    requirements: (Array.isArray(info.requirements) ? info.requirements : [])
      .map((r) => clampString(r, 300))
      .filter(Boolean)
      .slice(0, 30),
    schedule_items: (Array.isArray(info.schedule_items) ? info.schedule_items : [])
      .map((s) => clampString(s, 300))
      .filter(Boolean)
      .slice(0, 20),
    flow_steps: (Array.isArray(info.flow_steps) ? info.flow_steps : [])
      .map((f) => clampString(f, 300))
      .filter(Boolean)
      .slice(0, 15),
    announcement_note: clampString(info.announcement_note, 1500),
    registration_url: sanitizeOptionalUrlForWrite(info.registration_url || ''),
    contact_info: clampString(info.contact_info, 300),
    updated_at: serverTimestamp(),
  };
}

export async function saveSpmbInfo(info: SpmbInfo, role: AdminRole): Promise<CmsData> {
  const payload = sanitizeSpmbPayload(info);

  try {
    await setDoc(doc(db, 'spmb_info', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'spmb_info/main');
  }
  return loadCmsData(role);
}

// ---------- Editorial Approval Workflow ----------

export async function updateWorkflowStatus(
  collectionName: 'news_posts' | 'announcements' | 'website_pages',
  id: string,
  workflowStatus: WorkflowStatus,
  role: AdminRole,
): Promise<CmsData> {
  const path = `${collectionName}/${id}`;
  const updatePayload: Record<string, unknown> = {
    workflow_status: workflowStatus,
    updated_at: serverTimestamp(),
  };
  // Kepala madrasah updates only workflow_status + updated_at (enforced by rules).
  // Editor / Admin Website / Super Admin also sync is_published when setting published/draft.
  if (canRoleEditContent(role)) {
    updatePayload.is_published = workflowStatus === 'published';
  }
  try {
    await updateDoc(doc(db, collectionName, id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return loadCmsData(role);
}

// ---------- Profile ----------

function buildSchoolProfilePayload(profile: SchoolProfile): Record<string, unknown> {
  return {
    id: 'main',
    school_name: clampString(profile.school_name, 120) || 'MTsN 2 Kota Tangerang',
    short_name: clampString(profile.short_name, 40) || 'MTsN 2',
    tagline: clampString(profile.tagline, 120),
    logo_url: sanitizeOptionalImageUrlForWrite(profile.logo_url || ''),
    institution_label: clampString(profile.institution_label, 160),
    footer_institution_label: clampString(profile.footer_institution_label, 120),
    admin_button_label: clampString(profile.admin_button_label, 40),
    announcement_text: clampString(profile.announcement_text, 240),
    announcement_url: sanitizeOptionalUrlForWrite(profile.announcement_url || ''),
    npsn: clampString(profile.npsn, 30),
    nsm: clampString(profile.nsm, 30),
    accreditation: clampString(profile.accreditation, 20),
    founded_year: clampString(profile.founded_year, 20),
    student_count: clampString(profile.student_count, 20),
    teacher_count: clampString(profile.teacher_count, 20),
    stat_1_label: clampString(profile.stat_1_label, 60),
    stat_2_label: clampString(profile.stat_2_label, 60),
    stat_3_label: clampString(profile.stat_3_label, 60),
    stat_4_label: clampString(profile.stat_4_label, 60),
    hero_title: clampString(profile.hero_title, 160) || 'MTsN 2 Kota Tangerang',
    hero_subtitle: clampString(profile.hero_subtitle, 400),
    hero_image_url: sanitizeOptionalImageUrlForWrite(profile.hero_image_url),
    hero_primary_cta: clampString(profile.hero_primary_cta, 60),
    hero_secondary_cta: clampString(profile.hero_secondary_cta, 60),
    hero_font_family: sanitizePortalFont(profile.hero_font_family, 'jakarta'),
    body_font_family: sanitizePortalFont(profile.body_font_family, 'jakarta'),
    hero_title_scale: clampHeroTitleScale(profile.hero_title_scale),
    hero_subtitle_scale: clampHeroSubtitleScale(profile.hero_subtitle_scale),
    portal_text_scale: clampPortalTextScale(profile.portal_text_scale),
    hero_layout: sanitizeHeroLayout(profile.hero_layout),
    hero_text_align: sanitizeHeroTextAlign(profile.hero_text_align),
    hero_line_height: sanitizeHeroLineHeight(profile.hero_line_height),
    hero_letter_spacing: sanitizeHeroLetterSpacing(profile.hero_letter_spacing),
    hero_content_width: sanitizeHeroContentWidth(profile.hero_content_width),
    portal_heading_align: sanitizePortalHeadingAlign(profile.portal_heading_align),
    hero_show_stats: sanitizeHeroBoolean(profile.hero_show_stats, true),
    hero_show_highlights: sanitizeHeroBoolean(profile.hero_show_highlights, true),
    services_eyebrow: clampString(profile.services_eyebrow, 80),
    services_title: clampString(profile.services_title, 120),
    services_subtitle: clampString(profile.services_subtitle, 300),
    profile_eyebrow: clampString(profile.profile_eyebrow, 80),
    profile_heading: clampString(profile.profile_heading, 160),
    news_eyebrow: clampString(profile.news_eyebrow, 80),
    news_title: clampString(profile.news_title, 120),
    agenda_eyebrow: clampString(profile.agenda_eyebrow, 80),
    agenda_title: clampString(profile.agenda_title, 120),
    agenda_subtitle: clampString(profile.agenda_subtitle, 300),
    gallery_eyebrow: clampString(profile.gallery_eyebrow, 80),
    gallery_title: clampString(profile.gallery_title, 120),
    contact_eyebrow: clampString(profile.contact_eyebrow, 80),
    contact_title: clampString(profile.contact_title, 120),
    contact_subtitle: clampString(profile.contact_subtitle, 300),
    contact_form_title: clampString(profile.contact_form_title, 120),
    contact_form_subtitle: clampString(profile.contact_form_subtitle, 240),
    footer_nav_title: clampString(profile.footer_nav_title, 80),
    footer_links_title: clampString(profile.footer_links_title, 80),
    footer_contact_title: clampString(profile.footer_contact_title, 80),
    footer_social_title: clampString(profile.footer_social_title, 80),
    footer_description: clampString(profile.footer_description, 320),
    footer_copyright: clampString(profile.footer_copyright, 120),
    social_instagram: sanitizeOptionalUrlForWrite(profile.social_instagram || ''),
    social_youtube: sanitizeOptionalUrlForWrite(profile.social_youtube || ''),
    social_facebook: sanitizeOptionalUrlForWrite(profile.social_facebook || ''),
    social_tiktok: sanitizeOptionalUrlForWrite(profile.social_tiktok || ''),
    social_whatsapp: sanitizeOptionalUrlForWrite(profile.social_whatsapp || ''),
    principal_name: clampString(profile.principal_name, 120) || 'Kepala Madrasah',
    principal_title: clampString(profile.principal_title, 120),
    principal_photo_url: sanitizeOptionalImageUrlForWrite(profile.principal_photo_url),
    principal_greeting: clampString(profile.principal_greeting, 4000),
    history: clampString(profile.history, 6000),
    vision: clampString(profile.vision, 1500),
    missions: (Array.isArray(profile.missions) ? profile.missions : [])
      .map((m) => clampString(m, 400))
      .filter(Boolean)
      .slice(0, 20),
    address: clampString(profile.address, 400),
    phone: clampString(profile.phone, 60),
    email: clampString(profile.email, 120),
    service_hours: clampString(profile.service_hours, 160),
    maps_url: sanitizeOptionalUrlForWrite(profile.maps_url),
    updated_at: serverTimestamp(),
  };
}

export async function saveSchoolProfile(
  profile: SchoolProfile,
  role: AdminRole,
): Promise<CmsData> {
  const payload = buildSchoolProfilePayload(profile);

  try {
    await setDoc(doc(db, 'school_profile', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school_profile/main');
  }
  return loadCmsData(role);
}

// ---------- Contact Messages (Public Create, Restricted Read/Update/Delete) ----------

const PUBLIC_SUBMIT_COOLDOWN_MS = 20_000;

function checkPublicSubmitCooldown(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const storageKey = `mtsn2_cooldown_${key}`;
    const lastTs = Number(window.sessionStorage.getItem(storageKey) || '0');
    const elapsed = Date.now() - lastTs;
    if (lastTs > 0 && elapsed < PUBLIC_SUBMIT_COOLDOWN_MS) {
      const waitSec = Math.ceil((PUBLIC_SUBMIT_COOLDOWN_MS - elapsed) / 1000);
      throw new Error(`Mohon tunggu ${waitSec} detik sebelum mengirim lagi.`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Mohon tunggu')) {
      throw err;
    }
  }
}

function markPublicSubmitCooldown(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(`mtsn2_cooldown_${key}`, String(Date.now()));
  } catch {
    // Ignore storage restriction errors.
  }
}

export async function submitContactMessage(
  payload: Omit<ContactMessage, 'id' | 'is_read' | 'created_at'>,
): Promise<void> {
  checkPublicSubmitCooldown('contact');
  const email = clampString(payload.sender_email, 150);
  if (!isValidEmailFormat(email)) {
    throw new Error('Alamat email pengirim tidak valid.');
  }
  const senderName = clampString(payload.sender_name, 120);
  const subject = clampString(payload.subject, 160);
  const message = clampString(payload.message, 4000);
  if (!senderName || !subject || !message) {
    throw new Error('Nama, subjek, dan isi pesan wajib diisi.');
  }

  const id = sanitizeId(undefined, 'msg');
  const path = `contact_messages/${id}`;
  try {
    await setDoc(doc(db, 'contact_messages', id), {
      sender_name: senderName,
      sender_email: email,
      sender_phone: clampString(payload.sender_phone, 40),
      subject,
      message,
      is_read: false,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    markPublicSubmitCooldown('contact');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMessageRead(
  id: string,
  isRead: boolean,
  role: AdminRole,
): Promise<CmsData> {
  const path = `contact_messages/${id}`;
  try {
    await updateDoc(doc(db, 'contact_messages', id), {
      is_read: Boolean(isRead),
      updated_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return loadCmsData(role);
}

export async function deleteMessage(id: string, role: AdminRole): Promise<CmsData> {
  const path = `contact_messages/${id}`;
  try {
    await deleteDoc(doc(db, 'contact_messages', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- Testimonials / Pesan, Kesan & Karya ----------

function sanitizeTestimonialPayload(
  item: Omit<TestimonialMessage, 'id' | 'created_at' | 'updated_at'>,
  forcePublicPending = false,
) {
  const senderName = clampString(item.sender_name, 120);
  if (!senderName) {
    throw new Error('Nama pengirim wajib diisi.');
  }
  const message = clampString(item.message, 1500);
  if (!message) {
    throw new Error('Isi pesan atau kesan wajib diisi.');
  }
  const groupLabel = clampString(item.group_label || 'Alumni', 40) || 'Alumni';
  const rawAttachments = Array.isArray(item.attachment_urls) ? item.attachment_urls : [];
  const attachmentUrls = rawAttachments
    .map((u) => sanitizeOptionalImageUrlForWrite(String(u || '').trim()))
    .filter(Boolean)
    .slice(0, 6);

  return {
    sender_name: senderName,
    sender_role: clampString(item.sender_role || '', 100),
    group_label: groupLabel,
    rating: Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5))),
    message,
    avatar_url: sanitizeOptionalImageUrlForWrite(item.avatar_url || ''),
    attachment_urls: attachmentUrls,
    is_published: forcePublicPending ? false : Boolean(item.is_published),
    sort_order: forcePublicPending
      ? 0
      : Math.max(0, Math.min(10000, Math.round(Number(item.sort_order) || 0))),
  };
}

export async function submitPublicTestimonial(
  payload: Omit<TestimonialMessage, 'id' | 'is_published' | 'sort_order' | 'created_at' | 'updated_at'>,
): Promise<void> {
  checkPublicSubmitCooldown('testimonial');
  const id = sanitizeId(undefined, 'testi');
  const path = `testimonials/${id}`;
  const clean = sanitizeTestimonialPayload(
    { ...payload, is_published: false, sort_order: 0 },
    true,
  );
  try {
    await setDoc(doc(db, 'testimonials', id), {
      ...clean,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    });
    markPublicSubmitCooldown('testimonial');
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertTestimonial(
  item: Omit<TestimonialMessage, 'created_at' | 'updated_at'>,
  role: AdminRole,
): Promise<CmsData> {
  const isNew = !item.id;
  const id = sanitizeId(item.id || undefined, 'testi');
  const path = `testimonials/${id}`;
  const clean = sanitizeTestimonialPayload(item, false);
  try {
    if (isNew) {
      await setDoc(doc(db, 'testimonials', id), {
        ...clean,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'testimonials', id), {
        ...clean,
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
  return loadCmsData(role);
}

export async function toggleTestimonialPublished(
  id: string,
  isPublished: boolean,
  role: AdminRole,
): Promise<CmsData> {
  const path = `testimonials/${id}`;
  try {
    await updateDoc(doc(db, 'testimonials', id), {
      is_published: Boolean(isPublished),
      updated_at: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
  return loadCmsData(role);
}

export async function deleteTestimonial(id: string, role: AdminRole): Promise<CmsData> {
  const path = `testimonials/${id}`;
  try {
    await deleteDoc(doc(db, 'testimonials', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(role);
}

// ---------- User Roles Management (Super Admin Only) ----------

export async function upsertUserRole(
  entry: { uid: string; email: string; display_name: string; role: AdminRole },
  currentRole: AdminRole,
): Promise<CmsData> {
  const uid = entry.uid.trim();
  if (!uid || uid.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(uid)) {
    throw new Error('UID pengguna Firebase tidak valid (hanya huruf, angka, _ atau -).');
  }
  const email = clampString(entry.email, 150);
  if (!isValidEmailFormat(email)) {
    throw new Error('Format email pengguna tidak valid.');
  }
  const path = `user_roles/${uid}`;
  try {
    const existingSnap = await getDoc(doc(db, 'user_roles', uid));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'user_roles', uid), {
        email,
        display_name: clampString(entry.display_name, 120),
        role: entry.role,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'user_roles', uid), {
        email,
        display_name: clampString(entry.display_name, 120),
        role: entry.role,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return loadCmsData(currentRole);
}

export async function deleteUserRole(uid: string, currentRole: AdminRole): Promise<CmsData> {
  const path = `user_roles/${uid}`;
  try {
    await deleteDoc(doc(db, 'user_roles', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  return loadCmsData(currentRole);
}

// ---------- Explicit Initial Seed (Super Admin Click Only, Exactly 10 Docs) ----------

export async function seedInitialMadrasahData(role: AdminRole): Promise<CmsData> {
  try {
    const entries: Array<{ col: string; id: string; data: Record<string, unknown> }> = [
      ...INITIAL_SEED_LINKS.map((item, idx) => ({
        col: 'dynamic_links',
        id: `seed-link-${idx + 1}`,
        data: { ...item } as Record<string, unknown>,
      })),
      ...INITIAL_SEED_NEWS.map((item, idx) => ({
        col: 'news_posts',
        id: `seed-news-${idx + 1}`,
        data: { ...item } as Record<string, unknown>,
      })),
      ...INITIAL_SEED_AGENDA.map((item, idx) => ({
        col: 'agenda_events',
        id: `seed-agenda-${idx + 1}`,
        data: { ...item } as Record<string, unknown>,
      })),
      ...INITIAL_SEED_GALLERY.map((item, idx) => ({
        col: 'gallery_items',
        id: `seed-gallery-${idx + 1}`,
        data: { ...item } as Record<string, unknown>,
      })),
    ];

    const existingFlags = await Promise.all(
      entries.map(async (e) => (await getDoc(doc(db, e.col, e.id))).exists()),
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'school_profile', 'main'), {
      ...INITIAL_SEED_PROFILE,
      updated_at: serverTimestamp(),
    });

    entries.forEach((e, idx) => {
      const ref = doc(db, e.col, e.id);
      if (existingFlags[idx]) {
        batch.update(ref, { ...e.data, updated_at: serverTimestamp() });
      } else {
        batch.set(ref, { ...e.data, created_at: serverTimestamp(), updated_at: serverTimestamp() });
      }
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_initial_data');
  }
  return loadCmsData(role);
}

// ---------- Backup & Restore ----------

export const DEFAULT_BACKUP_SCOPES: BackupScopeKey[] = [
  'profile',
  'links',
  'news',
  'announcements',
  'agenda',
  'gallery',
  'pages',
  'documents',
  'spmb',
  'testimonials',
];

const ALLOWED_LINK_ICONS = new Set([
  'globe', 'book-open', 'graduation-cap', 'file-text', 'laptop',
  'library', 'award', 'shield-check', 'users', 'compass',
  'clipboard-check', 'external-link', 'landmark', 'calendar', 'mail',
]);
const ALLOWED_LINK_LOCATIONS = new Set(['navbar', 'service_card', 'footer']);
const ALLOWED_NEWS_CATEGORIES = new Set(['Prestasi', 'Pengumuman', 'Akademik', 'Kegiatan']);
const ALLOWED_AGENDA_CATEGORIES = new Set(['Akademik', 'Keagamaan', 'Kesiswaan', 'Rapat & Dinas']);
const ALLOWED_AGENDA_STATUS = new Set(['upcoming', 'ongoing', 'done']);
const ALLOWED_GALLERY_CATEGORIES = new Set(['Fasilitas', 'Kegiatan', 'Keagamaan', 'Prestasi']);
const ALLOWED_GALLERY_MEDIA = new Set(['image', 'video']);
const ALLOWED_PRIORITIES = new Set(['normal', 'penting', 'mendesak']);
const ALLOWED_DOC_CATEGORIES = new Set([
  'Surat Edaran', 'Kalender Akademik', 'Formulir', 'Panduan', 'Kurikulum', 'Lainnya',
]);
const ALLOWED_WORKFLOW = new Set(['draft', 'review', 'approved', 'published']);
const ALLOWED_MEDIA_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const ALLOWED_MEDIA_FOLDERS = new Set(['gallery', 'news', 'profile']);
const SAFE_DATA_IMAGE_PREFIX = /^data:image\/(jpeg|png|webp|gif);base64,/;

function pickEnum<T extends string>(raw: unknown, allowed: Set<string>, fallback: T): T {
  const val = String(raw ?? '').trim();
  return (allowed.has(val) ? val : fallback) as T;
}

export async function buildBackupEnvelope(
  data: CmsData,
  selectedScopes: BackupScopeKey[],
  options?: { includeMessages?: boolean; includeLogs?: boolean },
) {
  const scopeSet = new Set(selectedScopes);
  let freshMedia: MediaAssetItem[] = [];
  if (scopeSet.has('mediaAssets')) {
    try {
      freshMedia = await listMediaAssets(100);
    } catch {
      freshMedia = data.mediaAssets || [];
    }
  }

  const payloadData: Partial<CmsData> = {};
  if (scopeSet.has('profile')) payloadData.profile = data.profile;
  if (scopeSet.has('links')) payloadData.links = data.links;
  if (scopeSet.has('news')) payloadData.news = data.news;
  if (scopeSet.has('announcements')) payloadData.announcements = data.announcements;
  if (scopeSet.has('agenda')) payloadData.agenda = data.agenda;
  if (scopeSet.has('gallery')) payloadData.gallery = data.gallery;
  if (scopeSet.has('pages')) payloadData.pages = data.pages;
  if (scopeSet.has('documents')) payloadData.documents = data.documents;
  if (scopeSet.has('spmb')) payloadData.spmb = data.spmb;
  if (scopeSet.has('testimonials')) payloadData.testimonials = data.testimonials;
  if (scopeSet.has('mediaAssets')) payloadData.mediaAssets = freshMedia;
  if (options?.includeMessages) payloadData.messages = data.messages;
  if (options?.includeLogs) payloadData.activityLogs = data.activityLogs;

  const counts = {
    profile: scopeSet.has('profile') ? 1 : 0,
    links: scopeSet.has('links') ? data.links.length : 0,
    news: scopeSet.has('news') ? data.news.length : 0,
    announcements: scopeSet.has('announcements') ? data.announcements.length : 0,
    agenda: scopeSet.has('agenda') ? data.agenda.length : 0,
    gallery: scopeSet.has('gallery') ? data.gallery.length : 0,
    pages: scopeSet.has('pages') ? data.pages.length : 0,
    documents: scopeSet.has('documents') ? data.documents.length : 0,
    spmb: scopeSet.has('spmb') && data.spmb?.title ? 1 : 0,
    testimonials: scopeSet.has('testimonials') ? data.testimonials.length : 0,
    mediaAssets: scopeSet.has('mediaAssets') ? freshMedia.length : 0,
    messages: options?.includeMessages ? data.messages.length : 0,
    activityLogs: options?.includeLogs ? data.activityLogs.length : 0,
  };

  return {
    app: 'MTsN 2 Kota Tangerang CMS',
    version: 2,
    exported_at: new Date().toISOString(),
    source: 'firebase-firestore',
    scopes: selectedScopes,
    counts,
    data: payloadData,
  };
}

export function validateBackupPayload(raw: unknown): CmsData {
  return inspectBackupPayload(raw).data;
}

export function inspectBackupPayload(raw: unknown): BackupInspection {
  if (!raw || typeof raw !== 'object') {
    throw new Error('File backup JSON tidak valid.');
  }
  const candidate = raw as {
    version?: unknown;
    source?: unknown;
    exported_at?: unknown;
    data?: Partial<CmsData>;
  } & Partial<CmsData>;

  const root = candidate.data && typeof candidate.data === 'object' ? candidate.data : candidate;
  const hasAnySection =
    Boolean(root.profile && typeof root.profile.school_name === 'string') ||
    Array.isArray(root.links) ||
    Array.isArray(root.news) ||
    Array.isArray(root.announcements) ||
    Array.isArray(root.agenda) ||
    Array.isArray(root.gallery) ||
    Array.isArray(root.pages) ||
    Array.isArray(root.documents) ||
    Boolean(root.spmb && typeof root.spmb === 'object' && root.spmb.title) ||
    Array.isArray(root.testimonials) ||
    Array.isArray(root.mediaAssets);

  if (!hasAnySection) {
    throw new Error('Struktur file backup tidak dikenali atau tidak berisi data CMS yang valid.');
  }

  const profileValid = Boolean(root.profile && typeof root.profile.school_name === 'string');
  const spmbValid = Boolean(root.spmb && typeof root.spmb === 'object' && root.spmb.title);
  const validMedia = Array.isArray(root.mediaAssets)
    ? root.mediaAssets.filter(
        (m): m is MediaAssetItem =>
          Boolean(m) &&
          typeof m.id === 'string' &&
          typeof m.data_url === 'string' &&
          SAFE_DATA_IMAGE_PREFIX.test(m.data_url) &&
          m.data_url.length <= 750000,
      )
    : [];

  const data: CmsData = {
    profile: profileValid ? { ...EMPTY_PROFILE, ...root.profile, id: 'main' } : EMPTY_PROFILE,
    links: Array.isArray(root.links) ? root.links : [],
    news: Array.isArray(root.news) ? root.news : [],
    announcements: Array.isArray(root.announcements) ? root.announcements : [],
    agenda: Array.isArray(root.agenda) ? root.agenda : [],
    gallery: Array.isArray(root.gallery) ? root.gallery : [],
    pages: Array.isArray(root.pages) ? root.pages : [],
    documents: Array.isArray(root.documents) ? root.documents : [],
    spmb: spmbValid ? { ...EMPTY_SPMB, ...root.spmb, id: 'main' } : EMPTY_SPMB,
    mediaAssets: validMedia,
    messages: Array.isArray(root.messages) ? root.messages : [],
    testimonials: Array.isArray(root.testimonials) ? root.testimonials : [],
    activityLogs: Array.isArray(root.activityLogs) ? root.activityLogs : [],
  };

  const warnings: string[] = [];
  if (Array.isArray(root.mediaAssets) && validMedia.length < root.mediaAssets.length) {
    warnings.push(
      `${root.mediaAssets.length - validMedia.length} file media dilewati karena format/ukuran tidak valid.`,
    );
  }
  const hasMediaRefs =
    [
      data.profile.logo_url,
      data.profile.hero_image_url,
      data.profile.principal_photo_url,
      data.spmb.banner_url || '',
      ...data.news.map((n) => n.image_url),
      ...data.gallery.map((g) => g.image_url),
      ...data.pages.map((p) => p.image_url),
      ...data.testimonials.map((t) => t.avatar_url),
      ...data.testimonials.flatMap((t) => (Array.isArray(t.attachment_urls) ? t.attachment_urls : [])),
    ].some((u) => typeof u === 'string' && u.startsWith('media://'));

  if (hasMediaRefs && validMedia.length === 0) {
    warnings.push(
      'Beberapa foto menggunakan media:// internal, tetapi file backup ini tidak menyertakan data media. Foto akan tetap tampil jika masih ada di database.',
    );
  }
  if (!profileValid) {
    warnings.push('Profil & Identitas sekolah tidak terdapat dalam file backup ini.');
  }

  return {
    data,
    version: typeof candidate.version === 'number' ? candidate.version : 1,
    source: typeof candidate.source === 'string' ? candidate.source : 'unknown',
    exportedAt: typeof candidate.exported_at === 'string' ? candidate.exported_at : '',
    counts: {
      profile: profileValid ? 1 : 0,
      links: data.links.length,
      news: data.news.length,
      announcements: data.announcements.length,
      agenda: data.agenda.length,
      gallery: data.gallery.length,
      pages: data.pages.length,
      documents: data.documents.length,
      spmb: spmbValid ? 1 : 0,
      testimonials: data.testimonials.length,
      mediaAssets: validMedia.length,
      messages: data.messages.length,
      activityLogs: data.activityLogs.length,
    },
    warnings,
  };
}

export async function restoreBackupWithOptions(
  backup: CmsData,
  role: AdminRole,
  options: BackupRestoreOptions,
): Promise<{ data: CmsData; result: BackupRestoreResult }> {
  if (!canRoleEditSiteConfig(role)) {
    throw new Error('Pemulihan database hanya dapat dilakukan oleh Super Admin atau Admin Website.');
  }
  const activeScopes = new Set(options.scopes);
  const mode = options.mode;
  const onProgress = options.onProgress;

  const ops: Array<{ col: string; id: string; isSingleton?: boolean; data: Record<string, unknown> }> = [];

  if (activeScopes.has('profile') && backup.profile?.school_name) {
    ops.push({
      col: 'school_profile',
      id: 'main',
      isSingleton: true,
      data: buildSchoolProfilePayload(backup.profile),
    });
  }

  if (activeScopes.has('links')) {
    backup.links.forEach((link) => {
      ops.push({
        col: 'dynamic_links',
        id: sanitizeId(link.id, 'link'),
        data: {
          label: clampString(link.label, 80) || 'Tautan',
          url: sanitizeRequiredUrlForWrite(link.url, `URL tautan "${link.label}"`),
          description: clampString(link.description, 240),
          icon: pickEnum(link.icon, ALLOWED_LINK_ICONS, 'external-link'),
          location: pickEnum(link.location, ALLOWED_LINK_LOCATIONS, 'service_card'),
          sort_order: Math.max(0, Math.min(10000, Number(link.sort_order) || 1)),
          open_new_tab: Boolean(link.open_new_tab),
          is_active: Boolean(link.is_active),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('news')) {
    backup.news.forEach((post) => {
      const title = clampString(post.title, 200) || 'Berita';
      ops.push({
        col: 'news_posts',
        id: sanitizeId(post.id, 'news'),
        data: {
          title,
          slug: sanitizeSlug(post.slug, title),
          category: pickEnum(post.category, ALLOWED_NEWS_CATEGORIES, 'Pengumuman'),
          excerpt: clampString(post.excerpt, 500),
          content: clampString(post.content, 25000) || title,
          image_url: sanitizeOptionalImageUrlForWrite(post.image_url),
          author: clampString(post.author || 'Humas MTsN 2', 120),
          published_at: clampString(post.published_at || new Date().toISOString().slice(0, 10), 40),
          is_featured: Boolean(post.is_featured),
          is_published: Boolean(post.is_published),
          workflow_status: pickEnum(
            post.workflow_status,
            ALLOWED_WORKFLOW,
            post.is_published ? 'published' : 'draft',
          ),
          seo_title: clampString(post.seo_title || '', 160),
          meta_description: clampString(post.meta_description || '', 320),
          scheduled_at: clampString(post.scheduled_at || '', 40),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('announcements')) {
    (backup.announcements || []).forEach((item) => {
      const title = clampString(item.title, 200) || 'Pengumuman';
      ops.push({
        col: 'announcements',
        id: sanitizeId(item.id, 'ann'),
        data: {
          title,
          summary: clampString(item.summary, 500),
          content: clampString(item.content, 15000) || title,
          priority: pickEnum(item.priority, ALLOWED_PRIORITIES, 'normal'),
          published_at: clampString(item.published_at || new Date().toISOString().slice(0, 10), 40),
          valid_until: clampString(item.valid_until || '', 40),
          attachment_url: sanitizeOptionalUrlForWrite(item.attachment_url || ''),
          is_published: Boolean(item.is_published),
          workflow_status: pickEnum(
            item.workflow_status,
            ALLOWED_WORKFLOW,
            item.is_published ? 'published' : 'draft',
          ),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('agenda')) {
    backup.agenda.forEach((ev) => {
      ops.push({
        col: 'agenda_events',
        id: sanitizeId(ev.id, 'agenda'),
        data: {
          title: clampString(ev.title, 180) || 'Agenda',
          event_date: clampString(ev.event_date || new Date().toISOString().slice(0, 10), 40),
          time_range: clampString(ev.time_range, 80),
          location: clampString(ev.location, 180),
          category: pickEnum(ev.category, ALLOWED_AGENDA_CATEGORIES, 'Akademik'),
          description: clampString(ev.description, 2000),
          is_published: Boolean(ev.is_published),
          event_status: pickEnum(ev.event_status, ALLOWED_AGENDA_STATUS, 'upcoming'),
          image_url: sanitizeOptionalImageUrlForWrite(ev.image_url || ''),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('gallery')) {
    backup.gallery.forEach((item) => {
      ops.push({
        col: 'gallery_items',
        id: sanitizeId(item.id, 'gallery'),
        data: {
          title: clampString(item.title, 160) || 'Foto Galeri',
          category: pickEnum(item.category, ALLOWED_GALLERY_CATEGORIES, 'Kegiatan'),
          image_url: sanitizeRequiredImageUrlForWrite(item.image_url, `URL galeri "${item.title}"`),
          caption: clampString(item.caption, 600),
          taken_date: clampString(item.taken_date || new Date().toISOString().slice(0, 10), 40),
          is_published: Boolean(item.is_published),
          media_type: pickEnum(item.media_type, ALLOWED_GALLERY_MEDIA, 'image'),
          video_url: sanitizeOptionalUrlForWrite(item.video_url || ''),
          album: clampString(item.album || '', 80),
          sort_order: Math.max(0, Math.min(10000, Number(item.sort_order) || 0)),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('pages')) {
    (backup.pages || []).forEach((page) => {
      const title = clampString(page.title, 160) || 'Halaman';
      ops.push({
        col: 'website_pages',
        id: sanitizeId(page.id, 'page'),
        data: {
          title,
          slug: sanitizeSlug(page.slug, title).slice(0, 160),
          summary: clampString(page.summary, 400),
          content: clampString(page.content, 25000) || title,
          image_url: sanitizeOptionalImageUrlForWrite(page.image_url || ''),
          seo_title: clampString(page.seo_title || '', 160),
          meta_description: clampString(page.meta_description || '', 320),
          sort_order: Math.max(0, Math.min(10000, Number(page.sort_order) || 1)),
          is_published: Boolean(page.is_published),
          workflow_status: pickEnum(
            page.workflow_status,
            ALLOWED_WORKFLOW,
            page.is_published ? 'published' : 'draft',
          ),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('documents')) {
    (backup.documents || []).forEach((docItem) => {
      ops.push({
        col: 'documents',
        id: sanitizeId(docItem.id, 'doc'),
        data: {
          title: clampString(docItem.title, 180) || 'Dokumen',
          category: pickEnum(docItem.category, ALLOWED_DOC_CATEGORIES, 'Surat Edaran'),
          description: clampString(docItem.description, 500),
          file_url: sanitizeRequiredUrlForWrite(docItem.file_url, `URL dokumen "${docItem.title}"`),
          file_size_label: clampString(docItem.file_size_label || '', 40),
          published_at: clampString(docItem.published_at || new Date().toISOString().slice(0, 10), 40),
          is_published: Boolean(docItem.is_published),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  if (activeScopes.has('spmb') && backup.spmb && backup.spmb.title) {
    ops.push({
      col: 'spmb_info',
      id: 'main',
      isSingleton: true,
      data: sanitizeSpmbPayload(backup.spmb),
    });
  }

  if (activeScopes.has('testimonials')) {
    (backup.testimonials || []).forEach((item) => {
      const safeAttachments = (Array.isArray(item.attachment_urls) ? item.attachment_urls : [])
        .map((u) => sanitizeOptionalImageUrlForWrite(u))
        .filter(Boolean)
        .slice(0, 6);
      ops.push({
        col: 'testimonials',
        id: sanitizeId(item.id, 'testi'),
        data: {
          sender_name: clampString(item.sender_name, 120) || 'Alumni',
          sender_role: clampString(item.sender_role || '', 100),
          group_label: clampString(item.group_label || 'Alumni', 40) || 'Alumni',
          rating: Math.min(5, Math.max(1, Math.round(Number(item.rating) || 5))),
          message: clampString(item.message, 1500) || '-',
          avatar_url: sanitizeOptionalImageUrlForWrite(item.avatar_url || ''),
          attachment_urls: safeAttachments,
          is_published: Boolean(item.is_published),
          sort_order: Math.max(0, Math.min(10000, Math.round(Number(item.sort_order) || 0))),
          updated_at: serverTimestamp(),
        },
      });
    });
  }

  const mediaList = activeScopes.has('mediaAssets') ? (backup.mediaAssets || []) : [];
  const totalSteps = Math.max(1, ops.length + mediaList.length);
  let processed = 0;
  let restoredCount = 0;
  let deletedCount = 0;
  let skippedMediaCount = 0;

  // Restore structured content documents in chunks of 300 (Firestore hard limit 500/batch)
  const chunkSize = 300;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const slice = ops.slice(i, i + chunkSize);
    onProgress?.(processed, totalSteps, `Menyimpan data konten (${processed}/${totalSteps})...`);
    try {
      const existingFlags = await Promise.all(
        slice.map(async (op) =>
          op.isSingleton ? false : (await getDoc(doc(db, op.col, op.id))).exists(),
        ),
      );
      const batch = writeBatch(db);
      slice.forEach((op, idx) => {
        const ref = doc(db, op.col, op.id);
        if (op.isSingleton) {
          batch.set(ref, op.data);
        } else if (existingFlags[idx]) {
          batch.update(ref, op.data);
        } else {
          batch.set(ref, { ...op.data, created_at: serverTimestamp() });
        }
      });
      await batch.commit();
      processed += slice.length;
      restoredCount += slice.length;
      onProgress?.(processed, totalSteps, `Tersimpan ${processed}/${totalSteps} item...`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'restore_backup');
    }
  }

  // Restore media_assets safely (create-only because firestore.rules forbids updates; small batches avoid 10MB cap)
  if (mediaList.length > 0) {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('Sesi pengguna tidak ditemukan untuk memulihkan media.');
    }
    const mediaChunkSize = 5;
    for (let i = 0; i < mediaList.length; i += mediaChunkSize) {
      const slice = mediaList.slice(i, i + mediaChunkSize);
      onProgress?.(processed, totalSteps, `Memulihkan media/foto (${processed}/${totalSteps})...`);
      try {
        const batch = writeBatch(db);
        let batchWrites = 0;
        for (const asset of slice) {
          const assetId = sanitizeId(asset.id, 'media');
          const mime = pickEnum(asset.mime_type, ALLOWED_MEDIA_MIMES, 'image/webp');
          const folder = pickEnum(asset.folder, ALLOWED_MEDIA_FOLDERS, 'gallery');
          const dataUrl = String(asset.data_url || '');
          const sizeBytes = Math.max(1, Math.min(600000, Number(asset.size_bytes) || Math.round((dataUrl.length * 3) / 4)));
          if (
            dataUrl.length < 32 ||
            dataUrl.length > 750000 ||
            !SAFE_DATA_IMAGE_PREFIX.test(dataUrl)
          ) {
            skippedMediaCount += 1;
            continue;
          }
          const existsSnap = await getDoc(doc(db, 'media_assets', assetId));
          if (existsSnap.exists()) {
            skippedMediaCount += 1;
            continue;
          }
          batch.set(doc(db, 'media_assets', assetId), {
            data_url: dataUrl,
            mime_type: mime,
            folder,
            file_name: clampString(asset.file_name || assetId, 120) || assetId,
            size_bytes: sizeBytes,
            uploaded_by: currentUid,
            created_at: serverTimestamp(),
          });
          batchWrites += 1;
        }
        if (batchWrites > 0) {
          await batch.commit();
          restoredCount += batchWrites;
        }
        processed += slice.length;
        onProgress?.(processed, totalSteps, `Memproses media (${processed}/${totalSteps})...`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'restore_media_assets');
      }
    }
  }

  // Optional Replace Mode: remove existing items NOT present in the backup for selected array collections
  if (mode === 'replace') {
    const scopeToCol: Array<{ scope: BackupScopeKey; col: string }> = [
      { scope: 'links', col: 'dynamic_links' },
      { scope: 'news', col: 'news_posts' },
      { scope: 'announcements', col: 'announcements' },
      { scope: 'agenda', col: 'agenda_events' },
      { scope: 'gallery', col: 'gallery_items' },
      { scope: 'pages', col: 'website_pages' },
      { scope: 'documents', col: 'documents' },
      { scope: 'testimonials', col: 'testimonials' },
    ];
    for (const entry of scopeToCol) {
      if (!activeScopes.has(entry.scope)) continue;
      const keepIds = new Set(
        ops.filter((op) => op.col === entry.col).map((op) => op.id),
      );
      try {
        const snap = await getDocs(query(collection(db, entry.col), limit(250)));
        const toDelete = snap.docs.filter((d) => !keepIds.has(d.id));
        if (toDelete.length > 0) {
          onProgress?.(totalSteps, totalSteps, `Membersihkan ${toDelete.length} data lama di ${entry.col}...`);
          const delChunk = 300;
          for (let i = 0; i < toDelete.length; i += delChunk) {
            const batch = writeBatch(db);
            toDelete.slice(i, i + delChunk).forEach((d) => batch.delete(d.ref));
            await batch.commit();
            deletedCount += Math.min(delChunk, toDelete.length - i);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, entry.col);
      }
    }
  }

  onProgress?.(totalSteps, totalSteps, 'Memuat ulang data terbaru dari Firestore...');
  const freshData = await loadCmsData(role);
  return {
    data: freshData,
    result: {
      restoredCount,
      deletedCount,
      skippedMediaCount,
      restoredScopes: Array.from(activeScopes),
      mode,
    },
  };
}

export async function restoreBackupData(backup: CmsData, role: AdminRole): Promise<CmsData> {
  const { data } = await restoreBackupWithOptions(backup, role, {
    scopes: DEFAULT_BACKUP_SCOPES,
    mode: 'merge',
  });
  return data;
}
