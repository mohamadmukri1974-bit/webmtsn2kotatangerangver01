# Security Specification — MTsN 2 Kota Tangerang (Cloud Firestore)

## 1. Data Invariants
1. `school_profile/main` is publicly readable (`get`), cannot be listed or deleted, and can only be written by a verified `super_admin`.
2. `dynamic_links`, `news_posts`, `agenda_events`, and `gallery_items` expose ONLY active/published documents to the public (`is_active == true` or `is_published == true`); drafts and mutations require a verified `super_admin` or `editor`.
3. `contact_messages` contains PII (`sender_email`, `sender_phone`). Public visitors may only `create` unread messages (`is_read == false`) with strict field/length validation. Reading, updating (`is_read` and `updated_at` only), and deleting are restricted to verified `super_admin` or `operator`.
4. `user_roles/{userId}` is the Master Source of Truth for RBAC. Users may `get` only their own document; `list`, `create`, `update`, and `delete` are restricted strictly to verified `super_admin`.
5. `activity_logs` is append-only (`update` and `delete` denied unconditionally). Only verified admins may `create` entries matching their own `request.auth.uid`; only verified `super_admin` may `get`/`list`.
6. Every document ID on single-document operations passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
7. Every timestamp field (`created_at`, `updated_at`) is strictly validated against `request.time`.
8. Bootstrapped `super_admin` check requires BOTH matching email (`mohamadmukri1974@gmail.com`) AND `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Auth token `{ email: "mohamadmukri1974@gmail.com", email_verified: false }` attempts `update /school_profile/main`.
2. **Self-Role Escalation**: Authenticated non-admin attempts `create /user_roles/{ownUid}` with `{ role: "super_admin", ... }`.
3. **Unauthenticated Draft Scraping**: Anonymous visitor runs `list /news_posts` without `where('is_published', '==', true)`.
4. **PII Leak (Editor Reading Messages)**: Verified `editor` attempts `list /contact_messages`.
5. **Shadow Field Injection**: Public visitor submits `create /contact_messages/msg1` with extra ghost field `isAdmin: true`.
6. **Pre-Read Contact Message**: Public visitor submits `create /contact_messages/msg2` with `is_read: true`.
7. **Message Tampering by Operator**: Verified `operator` attempts `update /contact_messages/msg1` modifying `message` field.
8. **XSS URL Scheme Poisoning**: Verified `editor` attempts `create /dynamic_links/link1` with `url: "javascript:alert(1)"`.
9. **ID Poisoning Attack**: Verified `editor` attempts `create /news_posts/bad$id%20...` with invalid characters or length > 128.
10. **Audit Log Forgery**: Verified `editor` attempts `create /activity_logs/log1` with `actor_uid` set to another user's UID.
11. **Audit Log Tampering / Deletion**: Verified `super_admin` attempts `delete /activity_logs/log1` or `update /activity_logs/log1`.
12. **Client Timestamp Spoofing**: Verified `editor` attempts `create /agenda_events/ev1` with `created_at` set to a past timestamp instead of `request.time`.
