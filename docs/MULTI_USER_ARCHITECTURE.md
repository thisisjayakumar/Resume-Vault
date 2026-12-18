# Multi-User Resume Vault — Architecture Plan

Status: proposed design. No implementation yet.

Assumptions:
- Self-service accounts (email + password).
- One user can own many named resumes (e.g. "Backend", "Full-stack").
- Each resume has its own version history and its own share settings.
- A resume can be `private` (owner only), `password` (share link + per-resume password), or `public` (share link, no password).
- Public visitors see only the latest version. Owners see all versions in the dashboard.
- Existing single resume is migrated to a bootstrap user; old blob keys stay readable.

---

## 1. What changes from today

| Today | Multi-user |
|---|---|
| One global resume (`DOCUMENT_ID = 'resume'`) | `resumes` documents owned by a user |
| Global download password (`PASSWORD_HASH`) | Per-resume access password hash + access mode |
| Global admin password (`ADMIN_PASSWORD_HASH`) | User accounts with JWT auth |
| Upload sends `adminPassword` in multipart | Upload sends `Authorization: Bearer <jwt>` |
| Blob key = filename (`Resume_2026-...pdf`) | Blob key = `resumes/{ownerId}/{resumeId}/{versionUid}.pdf` |
| `list-versions` returns all versions publicly | Owner-only version list; public page shows latest only |
| Global per-IP lockout | Lockouts scoped to `scope:ip` (and publicId for downloads) |
| Google Drive env vars still required | Remove dead Google/Drive config, keep MongoDB + Netlify Blobs |
| One React page with global modals | Router: auth pages, owner dashboard, public share page |

Current code already has useful seams: `_shared/versions.ts` is keyed by `documentId`, `_shared/drive.ts` wraps Blobs, and `_shared/db.ts` caches Mongo clients. Keep those ideas; add tenancy and service boundaries.

---

## 2. Domain model (MongoDB)

### `users`

```ts
interface UserDoc {
  _id: ObjectId
  email: string              // lowercased, unique
  displayName: string
  passwordHash: string       // bcrypt
  role: 'user' | 'admin'     // admin is operational, not a global resume owner
  tokenVersion: number       // bump to revoke existing JWTs
  createdAt: Date
  updatedAt: Date
}
```

Indexes: `{ email: 1 }` unique.

### `resumes`

```ts
type AccessMode = 'private' | 'password' | 'public'

interface ResumeDoc {
  _id: ObjectId
  ownerId: ObjectId
  publicId: string           // random opaque id used in share URL
  title: string              // "Backend Resume"
  accessMode: AccessMode
  accessPasswordHash: string | null
  activeVersionId: string | null
  versionSeq: number         // atomic per-resume version counter
  createdAt: Date
  updatedAt: Date
}
```

Indexes:
- `{ ownerId: 1, updatedAt: -1 }`
- `{ publicId: 1 }` unique

Share URL: `/r/${publicId}`. Do not use filenames or user emails in URLs.

### `versions`

Extend existing collection. Replace single-resume `documentId: 'resume'` with `resumeId`.

```ts
interface VersionDoc {
  _id: ObjectId
  resumeId: ObjectId
  ownerId: ObjectId          // denormalized for defense-in-depth queries
  version: number
  versionLabel: string       // "v3.0"
  isLatest: boolean
  fileId: string             // blob key
  name: string               // display/download filename
  mimeType: 'application/pdf'
  size: number
  checksum: string           // sha256
  date: string
  createdTime: string
  createdAt: Date
}
```

Indexes:
- `{ resumeId: 1, version: -1 }`
- `{ resumeId: 1, isLatest: 1 }`
- `{ fileId: 1 }` unique

Keep last 3 versions per resume (`KEEP = 3`), same behavior as today.

### `attempts` (replaces `ip_attempts`)

```ts
interface AttemptDoc {
  key: string                // "download:<publicId>:<ip>" | "login:<ip>" | "admin:<ip>"
  attempts: number
  locked: boolean
  lockExpiry?: Date | null
  lastAttempt?: Date | null
  updatedAt: Date
}
```

Indexes: `{ key: 1 }` unique, partial TTL on `lockExpiry`. Old `ip_attempts` can expire/be dropped.

**Why scoped keys:** today one visitor failing 3 times locks the entire site for that IP. With per-`publicId` scopes, failures on one shared resume don't block other resumes or owners.

### Blob layout

```
resumes/{ownerId}/{resumeId}/{versionUid}.pdf
```

- `versionUid` is random (`crypto.randomUUID()`), never the filename.
- Blobs are only readable through functions; no direct public URLs.
- Existing legacy keys remain valid because download passes `version.fileId` to the blob adapter.

---

## 3. Backend design

### Layers

```
netlify/functions/
  _shared/
    domain/
      types.ts                 # User, Resume, Version, AccessMode, DTOs
      errors.ts                # DomainError: NotFound, Forbidden, Conflict, Invalid
    application/
      auth-service.ts          # register, login, issue/verify session identity
      resume-service.ts        # create, list, update, delete, upload version, download
      version-service.ts       # add version, prune, active version
      access-policy.ts         # canDownload(actor, resume, credential)
    ports/
      repositories.ts          # UserRepository, ResumeRepository, VersionRepository, AttemptRepository
      blob-store.ts            # BlobStore: put/get/delete
      turnstile-verifier.ts    # optional captcha port
    infra/
      mongo-client.ts          # cached Mongo connection
      mongo-repositories.ts    # Mongo adapters implementing ports
      netlify-blob-store.ts    # Netlify Blobs adapter (replaces drive.ts)
      turnstile.ts             # real Turnstile adapter
    http/
      handler.ts               # withApi wrapper: CORS, JSON/multipart, auth, errors, requestId
      response.ts              # json/pdf helpers
      cors.ts, logger.ts, validate.ts
    container.ts               # composition root: wires concrete adapters into services
  auth-register.ts             # thin handler
  auth-login.ts
  auth-me.ts
  resumes.ts                   # GET list / POST create
  resume.ts                    # GET detail / PATCH settings / DELETE
  upload-resume.ts             # POST multipart version upload
  download-resume.ts           # POST owner/public download
```

Rule: Netlify handler files contain **no Mongo/Blob calls and no business rules**. They parse input and call one service method inside `withApi`.

### Interfaces (ports)

```ts
interface UserRepository {
  findByEmail(email: string): Promise<User | null>
  findById(id: string): Promise<User | null>
  create(input: NewUser): Promise<User>
}

interface ResumeRepository {
  listByOwner(ownerId: string): Promise<Resume[]>
  findOwned(resumeId: string, ownerId: string): Promise<Resume | null>
  findByPublicId(publicId: string): Promise<Resume | null>
  create(input: NewResume): Promise<Resume>
  updateOwned(resumeId: string, ownerId: string, patch: ResumePatch): Promise<Resume | null>
  deleteOwned(resumeId: string, ownerId: string): Promise<boolean>
  nextVersionNumber(resumeId: string, ownerId: string): Promise<number>
}

interface VersionRepository {
  listByResume(resumeId: string): Promise<Version[]>
  findOwned(versionId: string, resumeId: string, ownerId: string): Promise<Version | null>
  add(input: NewVersion): Promise<Version>
  markLatest(resumeId: string, versionId: string): Promise<void>
  pruneOldest(resumeId: string, keep: number): Promise<Version[]>
}

interface BlobStore {
  put(key: string, data: Buffer, contentType: string): Promise<void>
  get(key: string): Promise<Buffer | null>
  delete(key: string): Promise<void>
}
```

Services depend only on these interfaces. Tests use in-memory implementations; production uses Mongo/Netlify adapters.

### Ownership rules

- Every owner operation takes `actorId` and queries `{ _id, ownerId }`. Never load by id then check in a handler only.
- Public operations load by `publicId` and map to a safe public DTO containing only:
  `title`, `ownerDisplayName`, `accessMode`, `latestVersion {name, date, size}`.
- Never return `ownerId`, `accessPasswordHash`, `fileId` blob keys, or email in public responses.
- Upload rejects unless the authenticated user owns `resumeId`.
- Download authorization:
  1. Valid owner JWT for that resume → allow (any version).
  2. `accessMode = 'public'` and valid `publicId` → allow latest.
  3. `accessMode = 'password'` and valid `publicId` and matching resume password → allow latest.
  4. `accessMode = 'private'` → owner only.
  5. Requested `versionId` only honored for owner; public gets latest only.

### Design patterns and SOLID mapping

| Principle / pattern | Where | What it buys |
|---|---|---|
| SRP | handler / service / repository / adapter split | HTTP, rules, persistence, storage change independently |
| OCP | `AccessPolicy` strategy per mode; `BlobStore` port | Add new access mode or S3 adapter without editing download handler |
| LSP | `MongoResumeRepository` and `InMemoryResumeRepository` share contract | Tests and prod drop-in replace each other |
| ISP | Small per-aggregate repo ports and `BlobStore` | Handlers using auth never depend on resume storage APIs |
| DIP | Services receive ports via constructor; `container.ts` wires concrete adapters | Business logic testable without Mongo/Netlify |
| Repository | `MongoResumeRepository`, `MongoVersionRepository`, `MongoUserRepository` | Hides collection/query/index details |
| Adapter | `NetlifyBlobStore`, `Mongo*`, `TurnstileVerifier` | Keeps vendor SDKs at edges |
| Strategy | `PublicAccess`, `PasswordAccess`, `PrivateAccess`, `OwnerAccess` | One policy object per mode, no nested ifs |
| Composition root / Factory | `getContainer()` cached per function instance | One place constructs graph; warm Lambda reuses connection |
| Middleware / Decorator | `withApi({ auth: 'required' | 'optional' }, handler)` | Auth, CORS, errors, request ID consistently applied |
| Facade | `ResumeService` | Handler calls one operation; upload/version/blob ordering hidden |
| Template Method (lite) | `withApi` wraps handler lifecycle | Removes copy-pasted method/CORS/error boilerplate |

Avoid patterns that do not pay rent: no generic event bus, no ORM, no multi-level repository-of-repositories.

### API contract

| Endpoint | Auth | Input | Output |
|---|---|---|---|
| `POST auth-register` | none + rate limit | `{email, password, displayName}` | `201 {token, user}` |
| `POST auth-login` | none + rate limit | `{email, password}` | `200 {token, user}` |
| `GET auth-me` | Bearer | — | `{user}` |
| `GET resumes` | Bearer | — | `{resumes: ResumeSummary[]}` |
| `POST resumes` | Bearer | `{title, accessMode?, accessPassword?}` | `201 {resume}` |
| `GET resume?id=` | Bearer | — | `{resume, versions}` |
| `PATCH resume?id=` | Bearer | `{title?, accessMode?, accessPassword?}` | `{resume}` |
| `DELETE resume?id=` | Bearer | — | `204` (deletes versions + blobs) |
| `POST upload-resume` | Bearer + owner | multipart `resumeId`, `resume` PDF | `201 {version}` |
| `POST download-resume` | Owner Bearer or share credential | `{publicId?, resumeId?, versionId?, password?, turnstileToken?}` | PDF response |
| `GET public-resume?publicId=` | none | — | safe public summary |

Auth token: JWT `{ sub: userId, role, tv: tokenVersion }`, expiry 2h–12h (choose before build). Frontend stores in memory/sessionStorage and sends `Authorization: Bearer`. Bump `tokenVersion` to revoke.

### Request flow: upload

1. `upload-resume` wrapped by `withApi({ auth: 'required' })`.
2. Handler parses multipart: `resumeId` + PDF file.
3. `ResumeService.uploadVersion(actorId, resumeId, file)`:
   - verify ownership through `ResumeRepository.findOwned`.
   - validate MIME, `%PDF` magic bytes, size cap (10 MB; consider 5 MB for serverless payload safety).
   - allocate version number atomically from resume doc.
   - build key `resumes/{ownerId}/{resumeId}/{uuid}.pdf`; `BlobStore.put`.
   - create version doc; mark latest; update `resume.activeVersionId`.
   - prune old versions + delete pruned blobs.
   - if DB write fails after blob put, delete blob (compensating cleanup).
4. Return version metadata only.

### Request flow: shared download

1. Visitor opens `/r/:publicId`.
2. `GET public-resume?publicId=` returns title/owner/accessMode/latest metadata. Private returns 404.
3. `public`: click Download calls `download-resume` with `publicId`; policy allows; returns latest PDF.
4. `password`: modal asks password; `download-resume` checks attempts for `download:{publicId}:{ip}`, Turnstile if configured, verifies per-resume password hash, allows or increments attempt.
5. Owner dashboard calls same endpoint with Bearer + `resumeId` + optional `versionId`; owner policy bypasses share password.

---

## 4. Frontend design

### Routes

| Route | Screen | Access |
|---|---|---|
| `/` | Landing with sign in / create account; if logged in redirect to `/dashboard` | public |
| `/login` | Login form | public |
| `/register` | Registration form (hidden/disabled if self-signup off) | public |
| `/dashboard` | Resume cards for current user + "New resume" | owner |
| `/dashboard/resumes/:id` | Resume workspace: latest, upload, version history, share settings | owner |
| `/r/:publicId` | Public resume page: owner name, title, latest download | public if share enabled |

Use React Router (`react-router-dom`) because share links need real URLs and SPA redirects already send all paths to `index.html`.

### Component tree

```
src/
  app/
    App.tsx                    # router + providers
    routes.tsx
  features/
    auth/
      AuthProvider.tsx         # user, token, login/register/logout
      ProtectedRoute.tsx
      LoginPage.tsx
      RegisterPage.tsx
    resumes/
      api.ts                   # typed calls for owner endpoints
      useResumes.ts
      ResumeListPage.tsx
      ResumeCard.tsx
      NewResumeModal.tsx
      ResumeDetailPage.tsx
      UploadVersionForm.tsx    # dropzone, progress, PDF-only validation
      VersionList.tsx          # download/delete? owner actions
      ResumeSettings.tsx       # title, access mode, password, share link
      ShareLinkBox.tsx         # copy URL
    share/
      api.ts
      PublicResumePage.tsx
      DownloadPasswordModal.tsx
  components/ui/               # Modal, Button, Input, Spinner
  lib/
    http.ts                    # axios instance, auth header, error normalization
```

### Screens

**Dashboard** — header with user display name + logout, grid of resume cards:
- Card: title, access badge (`Private` / `Password` / `Public`), latest version + date, version count, "Open".
- Primary button: "New resume" → title only; defaults to `private`.
- Empty state with create button.

**Resume workspace** — two columns on desktop, stacked on mobile:
- Left: latest version card + upload dropzone ("Drop PDF or click"). Upload requires owner auth; button disabled until file selected; shows progress and new version success.
- Right: Settings card: title, access mode radio/select, access password field (only for `password` mode), "Copy share link", "Delete resume" with confirmation. Version history list with date/size/version label and owner download.

**Public page** — clean read-only card:
- Owner display name + resume title + "Updated <date>".
- If `private`: "Resume not found" (avoid leaking existence).
- If `public`: Download button directly.
- If `password`: Download opens existing password modal, adapted to send `publicId` and show remaining attempts/lock timer.
- No version history, no admin link, no owner data beyond display name.

### Frontend state and SOLID

- `AuthProvider` owns auth state; components consume `useAuth()`. Token attached by one axios interceptor in `lib/http.ts`.
- `features/*/api.ts` are thin interfaces over endpoints; pages never call `axios` directly.
- Feature components split by responsibility: `UploadVersionForm` handles file selection/progress; `ResumeSettings` handles access policy; `VersionList` renders read-only history.
- No global state library. Add TanStack Query only if cache invalidation becomes painful; current size does not justify it.

---

## 5. Security and limits

- Per-resume passwords hashed with bcrypt; never returned by APIs.
- Ownership enforced in repository queries; public DTOs strip internal fields.
- Login rate limit keyed by IP (and optionally email+IP), download attempts keyed by `publicId + IP`; existing 24h lock semantics can stay configurable.
- Turnstile remains optional and applies to anonymous password downloads and registration/login if enabled.
- Validate slug/title lengths, PDF magic bytes, MIME, and 10 MB cap.
- JWT secret stays env-only. Remove hardcoded site ID/credentials from code.
- Delete resume cascades: versions, then blobs, then resume doc; failed blob deletes logged for retry, not silently ignored.
- Clean dead Google Drive env from `env.ts` and `.env.example`; remove `googleapis` dependency from functions package when no longer imported.

---

## 6. Migration path (incremental, shippable)

1. **Schema + migration script** (`scripts/migrate-multi-user.ts`):
   - create indexes for `users`, `resumes`, `versions`, `attempts`.
   - create bootstrap user from `BOOTSTRAP_EMAIL` + `BOOTSTRAP_PASSWORD_HASH`.
   - create one legacy `resumes` doc owned by bootstrap user, with `publicId` from env or generated; `accessPasswordHash = old PASSWORD_HASH`; `accessMode = 'password'` (preserve old behavior).
   - assign existing `versions` docs (where `documentId: 'resume'`) to that resume; copy `PASSWORD_HASH` to the resume; leave old blob keys untouched.
2. **Backend foundation**: domain types, ports, Mongo repos, BlobStore adapter, container, `withApi`.
3. **Auth endpoints + tests**: register, login, me, token/ownership checks.
4. **Owner resume endpoints + upload/download rewrite**: keep existing download behavior for legacy resume via its access password.
5. **Frontend auth + dashboard**: login/register, resume list/detail/upload/settings, replace AdminModal.
6. **Public share page**: `/r/:publicId`, redirect legacy share link or document new URL; remove global password modal usage.
7. **Cleanup**: remove `admin-auth.ts`, `check-attempts.ts` global scope, `PASSWORD_HASH`/`ADMIN_PASSWORD_HASH`, old `metadata` migration path, Google env/deps.

Each phase leaves the app deployable; migration is idempotent.

---

## 7. Decisions to confirm before build

1. **Self-service signup or invite-only?** Recommended: self-service with env switch `ALLOW_SELF_SIGNUP`, plus rate limit + optional Turnstile. Invite-only is a small variant.
2. **Should public page show version history?** Recommended: no, latest only; owners see history in dashboard. Preserves privacy and simplifies public contract.
3. **One user many resumes vs one resume per user?** Recommended: many resumes per user; schema costs nothing extra and supports targeted shares (e.g. backend vs full-stack).
4. **Token lifetime / refresh?** Recommended: 12h JWT, re-login on expiry; skip refresh tokens until needed.
5. **Keep email/password or add OAuth later?** Recommended: email/password now; `AuthService` port boundary leaves room for OAuth adapter later.
6. **Max upload size?** Current 10 MB may exceed Netlify synchronous response limits for base64 PDFs. Recommended: keep 10 MB input but test actual deployed download response; lower to 5 MB if needed or move download to streamed response later.
