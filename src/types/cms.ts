export type LinkLocation = 'navbar' | 'service_card' | 'footer';

export type AdminRole =
  | 'super_admin'
  | 'admin_website'
  | 'editor'
  | 'kontributor'
  | 'kepala_madrasah'
  | 'operator';

export type WorkflowStatus = 'draft' | 'review' | 'approved' | 'published';

export type IconKey =
  | 'globe'
  | 'book-open'
  | 'graduation-cap'
  | 'file-text'
  | 'laptop'
  | 'library'
  | 'award'
  | 'shield-check'
  | 'users'
  | 'compass'
  | 'clipboard-check'
  | 'external-link'
  | 'landmark'
  | 'calendar'
  | 'mail';

export type PortalFontKey =
  | 'jakarta'
  | 'inter'
  | 'poppins'
  | 'montserrat'
  | 'nunito'
  | 'playfair'
  | 'merriweather'
  | 'lora';

export type HeroLayoutKey = 'split' | 'center' | 'reversed';
export type HeroTextAlignKey = 'left' | 'center' | 'right';
export type HeroLineHeightKey = 'tight' | 'normal' | 'relaxed';
export type HeroLetterSpacingKey = 'tight' | 'normal' | 'wide';
export type HeroContentWidthKey = 'compact' | 'normal' | 'wide';
export type PortalHeadingAlignKey = 'left' | 'center';

export interface SchoolProfile {
  id: string;
  school_name: string;
  short_name: string;
  tagline: string;
  logo_url?: string;
  institution_label?: string;
  footer_institution_label?: string;
  admin_button_label?: string;
  announcement_text?: string;
  announcement_url?: string;
  npsn: string;
  nsm: string;
  accreditation: string;
  founded_year: string;
  student_count: string;
  teacher_count: string;
  stat_1_label?: string;
  stat_2_label?: string;
  stat_3_label?: string;
  stat_4_label?: string;
  hero_title: string;
  hero_subtitle: string;
  hero_image_url: string;
  hero_primary_cta?: string;
  hero_secondary_cta?: string;
  hero_font_family?: PortalFontKey;
  body_font_family?: PortalFontKey;
  hero_title_scale?: number;
  hero_subtitle_scale?: number;
  portal_text_scale?: number;
  hero_layout?: HeroLayoutKey;
  hero_text_align?: HeroTextAlignKey;
  hero_line_height?: HeroLineHeightKey;
  hero_letter_spacing?: HeroLetterSpacingKey;
  hero_content_width?: HeroContentWidthKey;
  portal_heading_align?: PortalHeadingAlignKey;
  hero_show_stats?: boolean;
  hero_show_highlights?: boolean;
  services_eyebrow?: string;
  services_title?: string;
  services_subtitle?: string;
  profile_eyebrow?: string;
  profile_heading?: string;
  news_eyebrow?: string;
  news_title?: string;
  agenda_eyebrow?: string;
  agenda_title?: string;
  agenda_subtitle?: string;
  gallery_eyebrow?: string;
  gallery_title?: string;
  contact_eyebrow?: string;
  contact_title?: string;
  contact_subtitle?: string;
  contact_form_title?: string;
  contact_form_subtitle?: string;
  footer_nav_title?: string;
  footer_links_title?: string;
  footer_contact_title?: string;
  footer_social_title?: string;
  footer_description?: string;
  footer_copyright?: string;
  social_instagram?: string;
  social_youtube?: string;
  social_facebook?: string;
  social_tiktok?: string;
  social_whatsapp?: string;
  principal_name: string;
  principal_title: string;
  principal_photo_url: string;
  principal_greeting: string;
  history: string;
  vision: string;
  missions: string[];
  address: string;
  phone: string;
  email: string;
  service_hours: string;
  maps_url: string;
  updated_at?: string;
}

export interface DynamicLink {
  id: string;
  label: string;
  url: string;
  description: string;
  icon: IconKey;
  location: LinkLocation;
  sort_order: number;
  open_new_tab: boolean;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export type NewsCategory = 'Prestasi' | 'Pengumuman' | 'Akademik' | 'Kegiatan';

export interface NewsPost {
  id: string;
  title: string;
  slug: string;
  category: NewsCategory;
  excerpt: string;
  content: string;
  image_url: string;
  author: string;
  published_at: string;
  is_featured: boolean;
  is_published: boolean;
  workflow_status?: WorkflowStatus;
  seo_title?: string;
  meta_description?: string;
  scheduled_at?: string;
  author_uid?: string;
  created_at?: string;
  updated_at?: string;
}

export type AnnouncementPriority = 'normal' | 'penting' | 'mendesak';

export interface Announcement {
  id: string;
  title: string;
  summary: string;
  content: string;
  priority: AnnouncementPriority;
  published_at: string;
  valid_until: string;
  attachment_url: string;
  is_published: boolean;
  workflow_status?: WorkflowStatus;
  author_uid?: string;
  created_at?: string;
  updated_at?: string;
}

export type AgendaCategory = 'Akademik' | 'Keagamaan' | 'Kesiswaan' | 'Rapat & Dinas';
export type AgendaEventStatus = 'upcoming' | 'ongoing' | 'done';

export interface AgendaEvent {
  id: string;
  title: string;
  event_date: string;
  time_range: string;
  location: string;
  category: AgendaCategory;
  description: string;
  is_published: boolean;
  event_status?: AgendaEventStatus;
  image_url?: string;
  created_at?: string;
  updated_at?: string;
}

export type GalleryCategory = 'Fasilitas' | 'Kegiatan' | 'Keagamaan' | 'Prestasi';
export type GalleryMediaType = 'image' | 'video';

export interface GalleryItem {
  id: string;
  title: string;
  category: GalleryCategory;
  image_url: string;
  caption: string;
  taken_date: string;
  is_published: boolean;
  media_type?: GalleryMediaType;
  video_url?: string;
  album?: string;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
}

export interface WebsitePage {
  id: string;
  title: string;
  slug: string;
  summary: string;
  content: string;
  image_url: string;
  seo_title: string;
  meta_description: string;
  sort_order: number;
  is_published: boolean;
  workflow_status?: WorkflowStatus;
  author_uid?: string;
  created_at?: string;
  updated_at?: string;
}

export type DocumentCategory =
  | 'Surat Edaran'
  | 'Kalender Akademik'
  | 'Formulir'
  | 'Panduan'
  | 'Kurikulum'
  | 'Lainnya';

export interface DocumentItem {
  id: string;
  title: string;
  category: DocumentCategory;
  description: string;
  file_url: string;
  file_size_label: string;
  published_at: string;
  is_published: boolean;
  created_at?: string;
  updated_at?: string;
}

export type SpmbBannerFit = 'auto' | 'contain' | 'cover';
export type SpmbBannerLayout = 'compact' | 'balanced' | 'wide';

export interface SpmbInfo {
  id: string;
  is_active: boolean;
  academic_year: string;
  title: string;
  subtitle: string;
  banner_url: string;
  banner_transparent_bg?: boolean;
  banner_fit?: SpmbBannerFit;
  banner_width_pct?: number;
  banner_max_height?: number;
  banner_layout?: SpmbBannerLayout;
  section_bg_opacity?: number;
  overview: string;
  requirements: string[];
  schedule_items: string[];
  flow_steps: string[];
  announcement_note: string;
  registration_url: string;
  contact_info: string;
  updated_at?: string;
}

export interface MediaAssetItem {
  id: string;
  data_url: string;
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
  folder: 'gallery' | 'news' | 'profile';
  file_name: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

export interface ContactMessage {
  id: string;
  sender_name: string;
  sender_email: string;
  sender_phone: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
  updated_at?: string;
}

export interface TestimonialMessage {
  id: string;
  sender_name: string;
  sender_role: string;
  group_label: string;
  rating: number;
  message: string;
  avatar_url: string;
  attachment_urls: string[];
  is_published: boolean;
  sort_order: number;
  created_at: string;
  updated_at?: string;
}

export interface UserRoleRecord {
  uid: string;
  email: string;
  display_name: string;
  role: AdminRole;
  created_at?: string;
  updated_at?: string;
}

export interface ActivityLog {
  id: string;
  actor_uid?: string;
  actor_email: string;
  actor_role: AdminRole;
  action:
    | 'LOGIN'
    | 'LOGOUT'
    | 'CREATE'
    | 'UPDATE'
    | 'DELETE'
    | 'APPROVE'
    | 'PUBLISH'
    | 'BACKUP'
    | 'RESTORE'
    | 'CONFIG';
  entity: string;
  entity_id?: string;
  summary: string;
  created_at: string;
}

export interface FirebaseMeta {
  projectId: string;
  databaseId: string;
  authDomain: string;
  appCheckEnabled?: boolean;
}

export interface CmsData {
  profile: SchoolProfile;
  links: DynamicLink[];
  news: NewsPost[];
  announcements: Announcement[];
  agenda: AgendaEvent[];
  gallery: GalleryItem[];
  pages: WebsitePage[];
  documents: DocumentItem[];
  spmb: SpmbInfo;
  mediaAssets: MediaAssetItem[];
  messages: ContactMessage[];
  testimonials: TestimonialMessage[];
  activityLogs: ActivityLog[];
  userRoles?: UserRoleRecord[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export type AdminSection =
  | 'overview'
  | 'news'
  | 'announcements'
  | 'agenda'
  | 'gallery'
  | 'pages'
  | 'documents'
  | 'spmb'
  | 'media'
  | 'links'
  | 'profile'
  | 'messages'
  | 'testimonials'
  | 'activity'
  | 'backup'
  | 'github'
  | 'settings';

export type BackupScopeKey =
  | 'profile'
  | 'links'
  | 'news'
  | 'announcements'
  | 'agenda'
  | 'gallery'
  | 'pages'
  | 'documents'
  | 'spmb'
  | 'testimonials'
  | 'mediaAssets';

export type BackupRestoreMode = 'merge' | 'replace';

export interface BackupInspection {
  data: CmsData;
  version: number;
  source: string;
  exportedAt: string;
  counts: Record<BackupScopeKey | 'messages' | 'activityLogs', number>;
  warnings: string[];
}

export interface BackupRestoreOptions {
  scopes: BackupScopeKey[];
  mode: BackupRestoreMode;
  onProgress?: (done: number, total: number, label: string) => void;
}

export interface BackupRestoreResult {
  restoredCount: number;
  deletedCount: number;
  skippedMediaCount: number;
  restoredScopes: BackupScopeKey[];
  mode: BackupRestoreMode;
}

export interface BackupHistoryEntry {
  id: string;
  type: 'backup' | 'restore';
  fileName: string;
  mode?: BackupRestoreMode;
  itemCount: number;
  createdAt: string;
}
