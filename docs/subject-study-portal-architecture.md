# Subject Study Portal: Product and Architecture Plan

**Status:** Implementation in progress
**Scope:** Personal use first, with a small invited friend group as a later step
**Last reviewed:** 2026-12-19

## 1. Product goal

Semester study materials currently live in many places: computer folders, downloaded slide decks, course sites, web links, YouTube and notes. The portal should make it easy to collect these items once, relate them to a subject and syllabus topic, then find and open them quickly during study.

The subject page is the organizing surface. It should feel like a well-organized subject repository: browse the syllabus, see the material for each topic, and return to recently used resources. It should not require a student to maintain a second, rigid folder hierarchy before getting value.

### Product principles

1. **Capture first, sort later.** Upload or save a resource in a few seconds. Unsorted resources remain visible in an inbox.
2. **Syllabus is the spine.** Resources can be linked to one or more syllabus topics, while remaining searchable at subject level.
3. **Open the original material.** PDFs and slides are rendered or downloaded from storage; web links open their source; YouTube plays in the existing embed.
4. **Activity is not mastery.** Track file/video activity separately from syllabus completion, confidence and revision.
5. **Personal before collaborative.** Single-owner subject data is the default. Sharing is deliberately a later increment.
6. **No unnecessary infrastructure.** Keep the existing Next.js, Firebase Auth and Firestore foundation. Add object storage only for file bytes.

## 2. Current project baseline

The app already contains useful building blocks:

- Google sign-in and a local guest mode in `contexts/AuthContext.tsx`.
- Firestore-backed user data and local browser storage in `lib/storage.ts`.
- User subject tracks and default syllabus data in `lib/types.ts` and `lib/data/subjects.ts`.
- Subject-linked assignments, flashcards and notes.
- YouTube playlist import through `app/api/youtube-playlist/route.ts` and an existing embedded player.
- PDF attachments in IndexedDB through `lib/pdfAttachments.ts`; these are currently local to the browser profile.
- Firestore rules that currently isolate data under `/users/{userId}/...` to the signed-in user with the same UID.

The pieces are not yet presented as one subject workspace. The dashboard and progress summaries contain Deep Learning-specific assumptions; imported playlists use a general tutorials scope; PDFs in IndexedDB do not follow an account across devices; there is no general resource record that relates files, links and videos to syllabus topics.

Deployment documentation should be reconciled before implementation. `DEPLOYMENT.md` describes a static export, but the app has a Next.js API route for playlist import and will need server-side authorization to issue private R2 upload/download URLs. The chosen deployment must support server routes. The current `next.config.ts` does not set `output: "export"`.

## 3. Proposed user experience

### Global navigation

- **All subjects**: a global overview and subject switcher.
- **Enter subject**: opens a stable subject URL, such as `/subjects/deep-learning`.
- Inside a subject: show the subject name, active context, a clear **All subjects** exit, and links to Overview, Syllabus, Materials, Notes, Flashcards, Checklist and Planner.
- Existing global tools remain available and take the selected subject as a filter/context. A route is the authoritative subject context; a last-used subject preference may improve the next visit but must not override an explicitly opened URL.
- Route state should work with browser Back/Forward, refresh and bookmarks. Do not implement focus mode as only a transient theme or boolean that hides the normal site.

### Subject overview

1. Continue studying: last-opened topic/resource, or next unfinished syllabus topic.
2. Syllabus coverage: units/topics with clear status and resource counts.
3. Recently opened resources.
4. Subject inbox: newly added items not yet assigned to a topic.
5. Quick actions: Add files, Save link/video, Add note, Open syllabus.

### Syllabus and topic browsing

- Render the syllabus in its existing unit/topic order.
- A topic page shows linked materials, notes and topic study status.
- Support topic search and a subject-wide resource search.
- Allow resources to be linked to several topics. Do not force copies of a file to appear in multiple folders.
- Allow an item to remain unassigned. The inbox is a normal part of the workflow, not an error state.

### Add material workflow

**Files:** choose or drag in multiple local files, select a subject, optionally select topic(s), then upload. Preserve the original filename and show upload progress and a retry action. A folder upload may be considered if browser support and user experience are satisfactory; individual multi-file selection is the reliable baseline.

**Links and YouTube:** paste a URL, normalize and validate it, show a title/preview where available, then save to a subject and optionally topic(s). YouTube playlist import remains available; allow a single video as well. Save the YouTube video ID/URL and metadata needed for display, not a copy of the audiovisual content.

**Unsorted intake:** if a subject is known but a topic is not, add to that subject's inbox. If even the subject is unknown, use a global inbox and require classification later.

### Resource opening

- PDF: in-app viewer when reliable, with open/download original actions.
- Slides and other supported files: browser preview where supported; otherwise download/open with the operating system.
- Web links: open the source in a new tab.
- YouTube: use the current embedded player and retain a direct YouTube link.
- Record `lastOpenedAt`; record watch progress only where existing player integration supports it. Do not mark a syllabus topic complete just because a resource was opened.

## 4. Architecture decisions

### Decision A: Firebase remains the identity and metadata layer

Keep Firebase Authentication for sign-in and Firestore for subjects, syllabus metadata, resource records, notes and progress. This reuses the app's existing account and security model. Do not add a second database for this feature.

### Decision B: Cloudflare R2 holds uploaded file bytes

Create one private R2 Standard bucket for original study files. Keep metadata in Firestore and file content in R2. R2 buckets are private unless public access is explicitly enabled. Use signed, time-limited URLs for browser transfers and viewing rather than making the bucket public.

Cloudflare currently lists a free monthly allowance of 10 GB-month storage, 1 million Class A operations and 10 million Class B operations, with no egress charge. The free allowance applies to Standard storage. Recheck the pricing page before launch; use a small upload size limit and show usage so growth is visible.

### Decision C: Files upload directly from browser to R2

The Next.js server issues a short-lived signed PUT URL after verifying the user's Firebase ID token and validating the requested file metadata. The browser uploads bytes directly to R2. This avoids routing large PDFs and slides through a serverless function.

The application server holds R2 credentials in server-only environment variables. Never ship R2 credentials to client code. For reads, the app requests an authorized short-lived signed GET URL. Signed URLs are bearer links, so keep their expiry short and avoid saving/logging them as durable resource URLs.

### Decision D: This is a private personal library by default

Each subject and its resources have one owner UID. Friend access is not implicit. The first release uses the current per-user Firestore boundary. Later sharing adds an explicit membership/role model before exposing shared data. No public R2 bucket or public file URL is needed for private study files.

### Decision E: Guest mode stays local

Guest mode can keep local notes/progress and local PDF behavior where it exists, but cannot use private cloud file storage or share across devices. Cloud file upload requires sign-in. Explain this at the upload action and preserve the current guest option for trying the app. Add explicit export/backup before any destructive local-to-cloud migration.

## 5. System diagram

```mermaid
flowchart LR
  Browser[Next.js study portal]
  Auth[Firebase Authentication]
  DB[(Firestore: subjects, resources, progress)]
  AppAPI[Next.js server routes]
  R2[(Private Cloudflare R2 bucket)]
  YouTube[YouTube embed / public metadata API]

  Browser -->|sign in| Auth
  Browser -->|owner-scoped metadata reads/writes| DB
  Browser -->|Firebase ID token| AppAPI
  AppAPI -->|verify token, authorize owner, sign URL| R2
  Browser -->|direct signed PUT/GET| R2
  Browser -->|embed / open source| YouTube
```

### Runtime requirements

Use a deployment that runs Next.js server routes, such as the existing Vercel deployment path. Static-only hosting is insufficient for authenticated URL signing unless the signing endpoint is separately hosted. Keep the signing service inside this app initially. A separate Cloudflare Worker is a possible future move if operational reasons justify it, not a launch requirement.

## 6. Data model

Use stable IDs and explicit links between resources and topics. Proposed Firestore shape:

```text
users/{uid}
  subjects/{subjectId}
    name, color, description?, createdAt, updatedAt
    syllabus/{syllabusVersion}
      title, source?, importedAt, units[]
    topics/{topicId}
      unitId, title, order, status, confidence?, updatedAt
    resources/{resourceId}
      type, title, description?, topicIds[], tags[], createdAt, updatedAt
      file: { objectKey, originalName, mimeType, sizeBytes, checksum? }
      link: { url, canonicalUrl? }
      youtube: { videoId, channelTitle?, durationSeconds?, playlistId? }
      activity: { lastOpenedAt?, watchSeconds? }
    notes/{noteId} (may link to existing VaultNote model)
```

This is a logical target, not a demand to migrate every existing collection in one pass. Existing subject progress, notes, playlist scope and vault note shapes should be mapped incrementally. Avoid storing a full high-volume resource library as one localStorage JSON value or one large Firestore document.

### Resource types

- `file`: uploaded PDF, presentation, image or other approved document.
- `link`: external webpage, learning platform or course page.
- `youtube_video`: one saved video reference.
- `youtube_playlist`: imported playlist reference and its video references.
- `note`: a native app note or a link to an existing note.

Resource metadata common fields: stable `id`, `ownerUid`, `subjectId`, title, optional description, `topicIds`, tags, added timestamp, updated timestamp, source/provenance, and optional pinned/favorite state. Keep resource type-specific fields separate; do not make one opaque blob that is hard to validate and search.

### Topic and syllabus identity

Syllabus text can change between semesters. Store a syllabus version and stable topic IDs, not only array indexes or titles. Preserve imported syllabus versions or provide an explicit update/mapping flow. Existing `SYLLABUS_DATA_VERSION` and `topicNames` are a useful starting point. Progress should be attached to a versioned topic identity or migrated deliberately when the syllabus changes.

### R2 object key

Use an opaque, owner-scoped key such as:

```text
users/{uid}/subjects/{subjectId}/resources/{resourceId}/{safeFileName}
```

Treat the key as an internal identifier, not a public URL. Validate MIME type, extension, size and path components server-side. Store the original display name in Firestore; sanitize the object key. Do not allow user-supplied paths to choose another UID's prefix.

## 7. API and operations

Proposed server endpoints (names can follow the existing App Router conventions):

- `POST /api/storage/upload-url`: verify Firebase ID token; validate owner, subject/resource IDs, file type and size; create a new resource ID/object key; return a short-lived signed PUT URL and required headers.
- `POST /api/storage/complete`: confirm upload metadata and write/mark the Firestore resource as ready. If metadata is written by the client instead, still add a server verification step before marking ready.
- `POST /api/storage/read-url`: verify token and ownership (or later membership) and return a short-lived signed GET URL.
- `DELETE /api/storage/resource`: authorize; mark metadata deleting; delete R2 object; remove/tombstone metadata only after successful deletion; make retry possible.
- Existing `POST /api/youtube-playlist`: retain public playlist import, add input validation/rate limiting appropriate to a personal app, and add a single-video save path without OAuth unless account playlist writes are explicitly requested.

Upload lifecycle:

```text
draft -> uploading -> uploaded -> ready
                   \-> failed (retry or discard)
ready -> deleting -> deleted
```

The database record and the R2 object cannot be committed in one transaction. Use a small lifecycle state, idempotent completion, and retryable cleanup. If upload succeeds but completion fails, offer retry and periodically clean stale temporary uploads. If deletion fails, retain a visible retryable state instead of silently losing the reference.

## 8. Authorization and privacy

- Verify Firebase ID tokens on server routes; do not trust a client-supplied UID.
- Authorize every request against the owner of the subject/resource before signing a URL.
- Keep R2 credentials and signing code server-only.
- Enforce upload size and allowed file type on the server, and use short-lived signed URLs scoped to one object and one operation.
- Use private bucket access. Do not use `r2.dev` or a public custom domain for private course files.
- Keep Firestore owner rules aligned with the existing `/users/{uid}/...` structure. Add tests for cross-user reads/writes when implementation begins.
- Never persist signed GET URLs as resource metadata. A copied signed URL works until it expires; explain this when implementing share links.
- Store only necessary YouTube metadata and link to the original platform. Do not download/cache audiovisual content.
- Friends should be invited by account identity into a subject with an explicit role. Avoid public-by-default subjects and shared write access to the owner's entire account.

## 9. Sharing design (later phase)

When the personal flow is proven, add:

```text
users/{ownerUid}/subjects/{subjectId}/members/{memberUid}
  role: "viewer" | "contributor"
  addedAt, addedBy
```

Owner controls membership; viewer can open/download and create their own notes if supported; contributor can add resources but cannot alter subject ownership or remove another member. Firestore rules and signed URL authorization must enforce the same membership policy. Start with invite-only, authenticated members. Public share links are out of scope for the first release.

## 10. Search and organizing behavior

First release search covers resource title, original filename, type, tags, topic title and URL host. Search the user's metadata records; do not add a separate search service. Support filters for type, topic, added date and unassigned/inbox. Full text inside PDFs, OCR and semantic/AI search are deferred.

Default organization:

- Subject > syllabus unit > topic (virtual navigation, not mandatory storage folders).
- Subject inbox for resources with no `topicIds`.
- Optional tags for cross-cutting concepts and exam terms.
- One resource record may be linked from multiple topics.
- Favorites/pins and recently opened are shortcuts, not a second organizational system.

## 11. Migration and backup

1. Preserve all existing local and Firestore data during rollout.
2. Add the subject portal alongside current routes; migrate subjects one by one.
3. Map current imported playlists to a chosen subject or leave them under the existing Tutorials collection until the user classifies them.
4. Add an explicit migration for existing IndexedDB PDFs: show local attachments, upload selected items, and keep each local copy until cloud upload is confirmed.
5. Keep links to legacy routes working or redirect only after subject routes are populated.
6. Add export of resource metadata as JSON/CSV and keep original files downloadable. A library backup should include a manifest linking filenames to subjects/topics; it need not duplicate YouTube content.
7. Never automatically delete local originals as part of upload.

## 12. Delivery plan

### Phase 0: foundation decisions and reconciliation

- Confirm the active deployment supports Next.js API routes and correct `DEPLOYMENT.md` accordingly.
- Add R2 bucket, CORS policy for the production app origin, server-only credentials and development environment variables.
- Add Firebase Admin token verification to the server runtime (or equivalent secure verification) and prove owner-only URL signing with one test file.
- Confirm Firestore rules and backup/export expectations before moving existing attachments.

### Phase 1: subject workspace shell

- Add `/subjects` and `/subjects/[subjectId]` routes and a subject context layout.
- Populate overview and syllabus from existing subject and syllabus data.
- Add subject selector and clear exit to All subjects.
- Make existing notes, flashcards, checklist and planner accept subject context without breaking their global views.
- Replace Deep Learning-only dashboard assumptions with subject-aware summaries incrementally.

### Phase 2: resource library without file upload

- Add resource metadata model and subject/topic association.
- Support saving a link, a single YouTube video and a playlist.
- Add resource list, inbox, filters, search, favorites, recent items and direct/open-in-app actions.
- Keep the current YouTube player; do not rebuild playback.

### Phase 3: private file upload and viewing

- Add signed upload/read URL endpoints and R2 integration.
- Support multiple-file upload, progress, retry, remove and size/type validation.
- Move PDF attachment UI to a storage-agnostic resource interface; support PDF viewer and fallback download.
- Add user-visible cloud storage usage and clear failure/offline states.
- Offer explicit IndexedDB PDF migration.

### Phase 4: personal study workflow polish

- Add topic-level notes and resource-linked notes/timestamps.
- Add topic status and confidence separate from resource completion.
- Add keyboard shortcuts, recently opened, continue studying and saved filters based on actual use.
- Add export/backup manifest.

### Phase 5: small-group sharing

- Add invite, viewer/contributor roles, member list and shared subject UX.
- Extend Firestore rules and URL authorization to membership.
- Add shared resource attribution and safe deletion/ownership behavior.
- Keep private notes private unless deliberately shared.

## 13. Acceptance criteria

### Personal MVP

- A signed-in user can open a subject using a stable route and return to All subjects.
- Subject overview and syllabus use current subject data.
- A resource can be added to the subject inbox, linked to a topic, moved to another topic, and opened from both places without duplication.
- User can save a direct link, a YouTube video and a YouTube playlist; video playback uses the YouTube player.
- Signed-in user can upload a supported file, see progress/failure/retry, reload the page and reopen the uploaded file on another device.
- Guest mode continues to work for existing local features and clearly explains that cloud uploads require sign-in.
- Another authenticated account cannot read metadata or obtain a signed URL for the owner's private file.
- Deleting a resource cleans up its object and metadata or leaves an actionable retry state.
- Existing notes, flashcards, planner, checklist, deep-learning progress and tutorial playlists remain available throughout migration.

### Friend sharing increment

- Only invited members can view a shared subject.
- A viewer cannot upload/delete/rename another member's files.
- A contributor's permitted actions are enforced by Firestore rules and server URL signing, not just hidden UI buttons.
- Removing a member revokes future URL issuance; previously issued signed URLs expire within the configured short window.

## 14. Risks and decisions to watch

| Risk | Design response |
|---|---|
| Materials remain scattered because upload is tedious | Multi-file intake, subject inbox, optional topic mapping and clear progress |
| Local files appear to be cloud-synced when they are not | Distinguish guest/local attachments from cloud files; require sign-in for cross-device access |
| Cloudflare credentials leak into browser | Issue narrow, expiring URLs server-side; never expose credentials |
| Unauthorized file access | Private bucket plus token verification and ownership/membership checks before signing each URL |
| Firestore metadata and R2 bytes become inconsistent | Upload lifecycle, idempotent completion, retryable cleanup and stale upload cleanup |
| Syllabus content changes and corrupts progress links | Versioned syllabus and stable topic IDs with explicit remapping |
| Subject mode strands the user in a hidden app state | Stable routes, route-driven active subject, visible All subjects exit and browser history |
| YouTube item changes/deletes or embed is blocked | Keep original URL, graceful unavailable state and open-on-YouTube fallback |
| Free storage allowance is exceeded | Show usage, choose Standard tier, review current pricing, and avoid storing video copies |
| Friend access accidentally exposes personal notes | Explicit resource membership, private-by-default notes, roles and rule-level enforcement |
| Static deployment cannot provide signed URL endpoints | Use a server-capable Next.js deployment or separately-hosted signer; update stale deployment docs |

## 15. Explicitly deferred

- Hundreds-of-users scaling, organization administration and multi-tenant billing.
- Public portals, public share links and discoverable resource catalogs.
- OCR, full-text extraction, AI semantic search and automatic syllabus matching.
- Automatic downloads or mirroring of YouTube videos.
- A desktop sync client, filesystem watcher or network-drive integration.
- Complex version control for uploaded files. Start with replace/rename history only if a real use case appears.
- Real-time collaborative editing and chat.

## 16. External implementation references

- [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/) — current free allowance and usage billing; recheck before launch.
- [Cloudflare R2 upload objects](https://developers.cloudflare.com/r2/objects/upload-objects/) — browser-to-R2 upload via server-generated presigned URL.
- [Cloudflare R2 presigned URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) — temporary access to one object and operation.
- [Cloudflare R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) — public access is explicitly enabled; keep this library private.
- [YouTube IFrame Player API](https://developers.google.com/youtube/iframe_api_reference) — embedded playback integration.
- [YouTube playlist API implementation](https://developers.google.com/youtube/data/guides/implementation/playlists) — public metadata import versus OAuth-required playlist writes.
