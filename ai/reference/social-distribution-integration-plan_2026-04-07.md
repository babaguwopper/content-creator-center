# Social Publishing + Distribution Integration Plan

**Project:** `content-creator-center`  
**Date:** 2026-04-07  
**Scope:** Instagram, Facebook Pages, X, YouTube, and DistroKid planning  
**Status:** Research-backed implementation plan

---

## 1. Executive summary

The current music manager already has the beginnings of the right architecture for a release-delivery hub:

- **versioned asset upload** in `media_assets`
- **document/reference upload** in `ai_documents`
- **content scheduling** in `content_calendar_events`
- **approval-aware external systems** in `connections` + connector worker planning
- **AI context selection** in `AIStudio`

That means the fastest path is **not** to create a separate subsystem from scratch.

Instead, the recommended direction is to add a new **Publishing & Distribution workspace** on top of the existing primitives and treat each destination as a connection-backed execution target.

### High-level recommendation

1. Keep the current app as the control plane.
2. Add a structured **Release Package** model for music + campaign delivery.
3. Add platform-specific **Publish Targets** and **Publish Jobs**.
4. Default every public posting/distribution connection to **`approval_required`**.
5. Use AI to assist with drafting, metadata mapping, and validation.
6. Keep the final external write path in a **regulated UI pipeline**.
7. Treat **DistroKid as manual-assisted / export-first** until a supported public API path is verified.

---

## 2. What the current product already gives us

The codebase already has several reusable building blocks.

### 2.1 Existing fit

#### Media asset persistence

Current `media_assets` already supports:

- uploaded files
- version history
- project linkage
- asset status
- tags
- notes
- metadata JSON

Relevant files:

- `server/app.js`
- `server/lib/dataStore.js`
- `src/pages/MediaLibrary.jsx`
- `test/api.test.js`

#### Reference/document persistence

Current `ai_documents` already supports:

- uploaded docs
- URL references
- summaries
- trust levels
- metadata
- indexing text

Relevant files:

- `server/app.js`
- `server/lib/dataStore.js`
- `src/pages/AIStudio.jsx`

#### Scheduling model

Current `content_calendar_events` already supports:

- title
- date
- platform
- content type
- description
- status
- project linkage

Relevant files:

- `server/app.js`
- `server/lib/dataStore.js`
- `src/pages/Calendar.jsx`

#### Connection + guardrail model

Current `connections` + `connectorWorkers` already supports:

- mapped platforms/systems
- auth method tracking
- permission levels (`read`, `write`, `approval_required`)
- write vs approval vs blocked planning
- activity logging

Relevant files:

- `src/pages/Connections.jsx`
- `server/lib/connectorWorkers.js`
- `src/pages/AIStudio.jsx`

### 2.2 Immediate additions landed in this pass

Small capability upgrades added now:

- `Facebook` added as a calendar platform option
- `DistroKid` added as a calendar platform option
- `Distribution` added as a connection type
- `Distribution` treated as internet-capable in connector worker planning
- new asset roles added:
  - `thumbnail`
  - `caption-pack`
  - `metadata-sheet`
  - `release-bundle`
- upload middleware now accepts broader operational file types:
  - `doc`, `docx`, `xls`, `xlsx`, `tsv`, `zip`

These are not full integrations yet, but they make the current portal more ready for the upcoming workflow.

---

## 3. Official-platform research summary

## 3.1 Instagram

### Official capability

Meta’s Instagram Platform supports publishing to **Instagram professional accounts** via:

- `/<IG_ID>/media`
- `/<IG_ID>/media_publish`
- container status checks
- content publishing limit checks

### Important constraints

- account must be a **professional account** connected to a Page
- Page Publishing Authorization may block publishing until completed
- image publishing expects **publicly accessible media URLs**
- large video flows support **resumable upload sessions**
- JPEG is the supported image format noted in the content-publishing guide
- Instagram accounts are limited to **100 API-published posts in a rolling 24-hour window**
- containers expire if not published in time

### Product implication

Instagram is feasible, but it strongly favors a **validated, scheduled job** model over direct “post immediately from chat” behavior.

### Minimum portal metadata to keep

- destination IG account
- caption
- media type (`image`, `carousel`, `reel`, `story`)
- asset mapping for each frame / video
- alt text for images when supported
- publish time
- creation container ID
- publish status / error status
- rate-limit usage snapshot

---

## 3.2 Facebook Pages

### Official capability

Meta’s Pages API supports creating and managing Page posts.

Official paths include:

- `POST /page_id/feed` for text/link posts
- `POST /page_id/photos` for photo posts
- video publishing through Meta’s Video API

### Important constraints

- requires Page access token and user tasks including content-related permissions
- permissions include `pages_manage_posts`, `pages_manage_engagement`, and `publish_video` for video publishing
- scheduled posts are supported officially
- scheduled publish time must be **between 10 minutes and 30 days in the future**
- app can only update posts it originally created

### Product implication

Facebook is the easiest platform here to support as a **first write-capable connector**, especially for scheduled link/photo/text content.

### Minimum portal metadata to keep

- destination Page
- post type (`feed`, `photo`, `video`, `link`)
- message
- link URL if applicable
- scheduled publish time
- audience targeting if used
- post ID / media ID returned by Meta
- publish state and audit events

---

## 3.3 YouTube

### Official capability

YouTube Data API supports video uploads via `videos.insert`, and Google’s guide explicitly shows resumable uploads plus OAuth 2.0 authorization.

### Important constraints

- requires **OAuth 2.0**
- uses the `youtube.upload` scope for upload authorization
- upload is tied to the authenticated user/channel
- sample upload flow uses resumable upload with retry/backoff logic
- upload metadata shown in the official guide includes:
  - `snippet.title`
  - `snippet.description`
  - `snippet.tags`
  - `snippet.categoryId`
  - `status.privacyStatus`

### Product implication

YouTube is a strong candidate for early implementation because:

- the API supports direct file upload
- the metadata model is structured and predictable
- the app already has versioned video assets

### Minimum portal metadata to keep

- channel connection
- video file asset
- title
- description
- tags
- category ID
- privacy status
- thumbnail asset
- upload status / external video ID
- retry state / resumable state

---

## 3.4 X

### Official capability

X’s current docs show:

- `POST /2/tweets` to create or edit a post for the authenticated user
- separate media-object creation flow where media is uploaded first, returning `media_id`
- post creation then references uploaded media IDs

### Important constraints

- X API is **pay-per-use / credit-based**
- post creation is an authenticated user action
- media is not embedded in the post request directly as raw file bytes
- media must be uploaded first, then referenced in post creation
- media limits documented in X media docs include:
  - image: `5 MB`
  - GIF: `15 MB`
  - video: `512 MB` when using `media_category=amplify_video`
- the post endpoint supports fields such as:
  - `text`
  - `media`
  - `made_with_ai`
  - `paid_partnership`
  - reply settings

### Product implication

X should be modeled as:

1. upload media
2. receive `media_id`
3. compose post payload
4. publish post

Scheduling should be **app-side** unless a native scheduling route is later confirmed and product-approved.

### Minimum portal metadata to keep

- destination X account
- text body
- attached media asset IDs
- AI-generated disclosure flag
- paid partnership flag
- reply settings
- returned post ID
- upload state / media IDs / attempt logs

---

## 3.5 DistroKid

### Official research finding

A search of DistroKid’s official support center for `API` surfaced only one unrelated result referring to streaming services reporting stats to DistroKid via API.

What did **not** surface in official support results:

- public developer documentation for artist-side release upload
- public release-ingestion API docs
- official OAuth/app model for third-party release publishing

### Product implication

At this time, DistroKid should be treated as:

- **manual-assisted**
- **export-first**
- potentially automatable only through a supported partner path, if one is later verified

That means the app should produce a **canonical release package** for DistroKid, not promise unsupported direct API upload.

### Recommended DistroKid strategy

#### Phase 1
- store all required release metadata in the portal
- collect masters, artwork, lyrics, credits, and supporting docs
- export a human-ready DistroKid package/checklist
- track upload completion manually in the portal

#### Phase 2
- optionally generate a DistroKid operator checklist and validation report
- support browser-assisted but still human-confirmed workflow only if terms and supportability are clear

#### Phase 3
- only implement direct upload if official public or partner documentation is verified

---

## 4. Recommended product direction

## 4.1 Add a new feature area: Publishing & Distribution Hub

This should sit beside the current pages as a dedicated workspace responsible for:

- intake of final files and docs
- creation of a structured release package
- platform-specific payload drafting
- scheduling and approvals
- job execution and retries
- result tracking

### Functional areas inside the hub

1. **Release package intake**
2. **Asset and document mapping**
3. **Metadata editor**
4. **Destination planning**
5. **AI drafting assistant**
6. **Approval queue**
7. **Publish/distribute execution log**

---

## 5. Upload screen plan

The upload experience should be a **guided workspace**, not a single blind file picker.

## 5.1 Recommended screen structure

### Left rail: package status

- release title
- completion score
- missing requirements count
- destination badges
- approval state

### Main content: step-based editor

#### Step 1 — Create or select release
- project
- release title
- release type (`single`, `EP`, `album`, `video drop`, `campaign bundle`)
- primary artist
- release date
- timezone

#### Step 2 — Upload assets
- audio masters
- cover art
- thumbnails
- promo video / short-form clips
- lyrics sheet
- caption pack
- metadata sheet
- release bundle ZIP

#### Step 3 — Upload documentation
- split sheets
- rights clearances
- lyric approvals
- artwork license proof
- distributor-specific notes
- campaign brief

#### Step 4 — Canonical metadata
- release-level metadata
- track-level metadata
- rights metadata
- platform notes

#### Step 5 — Destination mapping
- Instagram
- Facebook
- X
- YouTube
- DistroKid
- schedule / timing
- selected connection/account

#### Step 6 — Review + validation
- missing fields
- invalid media formats
- policy warnings
- approval requirement flags

#### Step 7 — Execute
- save as draft
- submit for approval
- publish now
- schedule publish
- export DistroKid package

---

## 5.2 Figma-style raw wireframe for the upload workspace

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Publishing & Distribution Hub                                               │
│ Release: Summer Night Drive — Single        Status: Draft · 78% complete    │
├───────────────┬──────────────────────────────────────────────────────────────┤
│ Left rail     │ Main workspace                                               │
│               │                                                              │
│ • Overview    │ [Step 1] Release identity                                    │
│ • Assets      │  - title                                                     │
│ • Docs        │  - artist                                                    │
│ • Metadata    │  - release type                                              │
│ • Destinations│  - release date                                              │
│ • Validation  │                                                              │
│ • Activity    │ [Step 2] Upload assets                                       │
│               │  - master audio                                              │
│ Missing: 5    │  - cover art                                                 │
│ Warnings: 2   │  - teaser video                                              │
│ Needs approval│  - YouTube thumbnail                                         │
│               │  - caption pack / metadata sheet                             │
│ IG / FB / YT  │                                                              │
│ X / DK        │ [Step 3] Platform payload tabs                               │
│               │  IG | FB | X | YT | DK                                       │
│               │   - selected account                                          │
│               │   - copy / caption                                            │
│               │   - media mapping                                             │
│               │   - publish time                                              │
│               │                                                              │
│               │ [Step 4] Review + execute                                    │
│               │  - validation results                                         │
│               │  - AI-generated disclosure flags                              │
│               │  - approval gate                                              │
│               │  - Publish / Schedule / Export                               │
└───────────────┴──────────────────────────────────────────────────────────────┘
```

---

## 6. Metadata model to keep track of

The portal should keep a **canonical metadata layer** that is platform-agnostic first, then map into platform payloads.

## 6.1 Release-level metadata

- internal release ID
- project ID
- release title
- release version / subtitle
- primary artist name
- featuring artists
- release type
- release date
- timezone
- label / imprint
- genre
- subgenre
- language
- explicit flag
- release status (`draft`, `ready`, `approved`, `scheduled`, `published`, `distributed`)
- notes

## 6.2 Track-level metadata

- track title
- version label (`radio edit`, `instrumental`, etc.)
- sequence number
- ISRC
- audio asset ID / version ID
- duration
- explicit / clean flag
- lyrics
- songwriter / composer credits
- producer credits
- contributor credits
- split information

## 6.3 Rights / documentation metadata

- split sheet document IDs
- artwork rights document IDs
- lyric rights confirmation
- copyright lines
- publishing information
- territories if applicable
- manual review required flag

## 6.4 Social-post metadata

- destination platform
- connected account/page/channel
- post type
- caption / message / text
- hashtags / tags
- CTA URL
- alt text
- thumbnail asset
- first comment draft
- AI-generated flag
- paid partnership flag
- reply settings
- scheduled publish timestamp
- external post ID
- publish status
- platform response payload

## 6.5 Distribution metadata (for DistroKid package)

Because a public API is not verified, store a canonical package with fields commonly needed by distributors:

- release title
- primary artist
- release date
- cover art asset
- track list and order
- per-track ISRC
- lyrics
- songwriter / composer / producer credits
- explicit flag per track
- rights / splits docs
- metadata sheet attachment
- package export timestamp
- human operator completion status

---

## 7. Persistence and save model

The current schema can be extended without discarding existing primitives.

## 7.1 Keep using current entities

### Keep `media_assets` for raw uploads and versioning
Use it for:

- audio masters
- artwork
- social clips
- thumbnails
- metadata sheets
- caption packs
- release bundles

### Keep `ai_documents` for supporting references and rights docs
Use it for:

- split sheets
- license agreements
- release briefs
- platform policy notes
- rollout documentation

### Keep `content_calendar_events` for visible schedule planning
Use it for:

- campaign date visibility
- internal launch calendar
- reminders and sequencing

### Keep `connections` for external account mapping
Use it for:

- Instagram business account
- Facebook Page
- YouTube channel
- X account
- DistroKid distribution workspace (manual/assisted)

---

## 7.2 Add new entities

### `release_profiles`
Canonical release package record.

Suggested fields:

- id
- user_id
- project_id
- title
- release_type
- primary_artist
- featured_artists_json
- release_date
- timezone
- label_name
- genre
- subgenre
- language
- explicit_flag
- status
- notes
- metadata_json
- created_at
- updated_at

### `release_assets`
Maps uploaded asset versions to release roles.

Suggested fields:

- id
- release_profile_id
- media_asset_id
- media_version_id
- role (`master_audio`, `cover_art`, `thumbnail`, `short_video`, `caption_pack`, `metadata_sheet`, `release_bundle`)
- platform_scope nullable
- required_flag
- created_at

### `release_documents`
Maps supporting docs to a release.

Suggested fields:

- id
- release_profile_id
- ai_document_id
- document_role
- required_flag
- created_at

### `publish_targets`
One per release/platform/account combination.

Suggested fields:

- id
- release_profile_id
- connection_id
- platform
- destination_identifier
- publish_mode (`manual`, `scheduled`, `immediate`, `export_only`)
- scheduled_for
- state (`draft`, `blocked`, `awaiting_approval`, `queued`, `posted`, `failed`, `completed_manual`)
- payload_json
- external_object_id
- created_at
- updated_at

### `publish_jobs`
Execution queue records.

Suggested fields:

- id
- publish_target_id
- job_type (`upload_media`, `create_container`, `publish_post`, `export_package`, `sync_status`)
- status
- retry_count
- last_error
- started_at
- completed_at
- created_at

### `publish_attempts`
Append-only audit of external actions.

Suggested fields:

- id
- publish_job_id
- request_summary
- request_payload_json
- response_payload_json
- status_code
- succeeded
- created_at

### `approval_requests`
Approval gate before public writes.

Suggested fields:

- id
- target_type
- target_id
- requested_by_user_id
- approved_by_user_id nullable
- state (`pending`, `approved`, `rejected`, `expired`)
- notes
- created_at
- resolved_at

---

## 8. How the save → upload → publish flow should work

## 8.1 Canonical flow

1. user uploads files into `media_assets`
2. user uploads supporting docs into `ai_documents`
3. user creates a `release_profile`
4. user maps asset versions to release roles via `release_assets`
5. user links supporting docs via `release_documents`
6. system validates required fields per destination
7. AI optionally drafts captions, titles, descriptions, tags, or checklist notes
8. system materializes `publish_targets`
9. if destination is public posting/distribution, approval gate is triggered
10. worker executes the target and records `publish_jobs` + `publish_attempts`
11. returned external IDs are saved back on the target/job
12. UI shows success/failure/retry state

---

## 8.2 Critical platform-specific connection notes

### Instagram / Facebook public media staging

The current app is local-first and stores uploads locally.

That is **not enough by itself** for some Meta publishing flows that expect public media URLs.

Recommended approach:

- keep local uploads as the source of truth
- add a **public staging layer** for publishable media
- stage selected assets to a temporary public URL or object store when preparing publish jobs
- for supported video flows, use Meta resumable upload where appropriate

Without this, Instagram image publishing in particular will be awkward or blocked.

### YouTube / X direct upload

These are easier because their upload flows can work directly with uploaded files through API clients / upload endpoints.

---

## 9. AI pipeline vs regulated UI pipeline

## 9.1 AI conversational pipeline

### What it looks like

The user types something like:

> Upload the final master, use the approved cover art, make an Instagram reel caption, an X post, a Facebook announcement, a YouTube upload draft, and prep the DistroKid release package for next Friday.

### What AI is good for here

- selecting likely assets from the library
- identifying missing metadata
- drafting captions and descriptions
- suggesting schedule timing
- mapping release docs into a checklist
- generating platform-specific payload drafts

### What AI should **not** do directly by default

- blind public posting
- irreversible distributor actions
- silent overwrites of structured metadata
- unreviewed scheduling of public content

---

## 9.2 Regulated UI pipeline

### What it looks like

The user moves through a structured publishing workspace with explicit steps:

- upload
- metadata
- destinations
- validation
- approval
- execute

### What this is best for

- public posting
- partner/distributor workflows
- schedule reliability
- compliance / rights-sensitive release operations
- debugging external connector failures

---

## 9.3 Recommended hybrid model

This is the recommended model for this app.

### Rule set

- **AI drafts**
- **UI validates**
- **human approves**
- **worker executes**

That means the consumer can “talk to the portal,” but the portal should translate the conversation into structured records, not directly into uncontrolled external writes.

### Recommended permission defaults

- Instagram: `approval_required`
- Facebook: `approval_required`
- X: `approval_required`
- YouTube: `approval_required`
- DistroKid: `approval_required` or `read` until a supported API path exists

---

## 10. Environment + secrets planning

When implementation starts, expect at minimum:

### Meta
- app ID
- app secret
- redirect URI
- permissions/app review prep

### YouTube / Google
- client ID
- client secret
- redirect URI
- authorized scopes

### X
- developer app credentials
- OAuth client info / tokens
- pricing / credit monitoring configuration

### DistroKid
- no public API secret assumptions should be made until a supported integration path is verified

### Internal
- public media staging base URL
- object storage config if used
- worker signing/encryption config
- encrypted token storage mechanism

---

## 11. Recommended implementation phases

## Phase 1 — Package model + upload workspace

Build first:

- `release_profiles`
- `release_assets`
- `release_documents`
- upload workspace UI
- validation engine
- package save/load flow

## Phase 2 — Social draft generation + approval queue

Build next:

- publish target generation
- approval requests
- AI-assisted caption/title/description drafting
- platform validation warnings

## Phase 3 — First direct connectors

Implement first:

1. Facebook Pages
2. YouTube
3. X
4. Instagram

Suggested order is based on implementation clarity and direct upload support.

## Phase 4 — DistroKid export mode

Implement:

- distributor package export
- metadata checklist
- operator completion tracking
- manual status sync in portal

## Phase 5 — Advanced orchestration

Implement:

- scheduled worker execution
- retries and partial-failure handling
- public media staging service
- AI package generation from conversation
- reporting for released vs failed vs pending targets

---

## 12. Short answer to “what should we do?”

### Do now

- build a **Publishing & Distribution Hub** inside the existing music manager
- use the current uploads, docs, connections, and AI primitives as the base
- model releases canonically before mapping to platforms
- make AI assistive, not authoritative
- keep all public posting/distribution behind approvals

### Do not do yet

- promise direct DistroKid upload
- wire public posting straight from chat without structured review
- depend on local-only file paths for Meta media publishing
- collapse platform payloads into a single unstructured notes field

---

## 13. Sources used for this plan

Official documentation reviewed:

- Instagram Platform content publishing: `https://developers.facebook.com/docs/instagram-platform/content-publishing`
- Facebook Pages API overview: `https://developers.facebook.com/docs/pages-api/`
- Facebook Pages posts: `https://developers.facebook.com/docs/pages-api/posts`
- YouTube Data API videos.insert: `https://developers.google.com/youtube/v3/docs/videos/insert`
- YouTube upload guide: `https://developers.google.com/youtube/v3/guides/uploading_a_video`
- X API overview: `https://docs.x.com/x-api/introduction`
- X posts create/edit: `https://docs.x.com/x-api/posts/create-post`
- X media introduction: `https://docs.x.com/x-api/media/introduction`
- DistroKid support center API search: `https://support.distrokid.com/hc/en-us/search?query=API`

Codebase references used:

- `server/app.js`
- `server/lib/dataStore.js`
- `server/lib/connectorWorkers.js`
- `src/pages/Connections.jsx`
- `src/pages/MediaLibrary.jsx`
- `src/pages/Calendar.jsx`
- `src/pages/AIStudio.jsx`
- `test/api.test.js`
