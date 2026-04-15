# Social Publishing Upload Workspace — Figma-Style Raw Spec

**Project:** `content-creator-center`  
**Date:** 2026-04-07  
**Purpose:** Raw-text UI specification for a future Publishing & Distribution Hub

---

## 1. Screen purpose

This workspace is where a music manager user should be able to:

- upload release assets and documentation
- create a structured release package
- map files to publishing/distribution destinations
- generate AI-assisted copy and metadata drafts
- review validation issues
- submit approved publish jobs or export packages

This is **not** a generic file uploader. It is a release-delivery operating screen.

---

## 2. Frame map

### Primary frame

`Publishing Hub / Release Intake / 1440 desktop`

### Supporting subframes

1. Asset tray modal
2. Document tray modal
3. Destination mapping drawer
4. Validation drawer
5. Approval modal
6. Execution log panel

---

## 3. Primary frame layout

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ Top bar                                                                      │
│ Search · Release selector · Save draft · Generate with AI · Submit           │
├───────────────┬───────────────────────────────────────────────┬──────────────┤
│ Left rail     │ Main editor                                   │ Right rail   │
│               │                                               │              │
│ Overview      │ Header: Release package title                 │ Completion   │
│ Assets        │ Subheader: artist / release date / status     │ score        │
│ Docs          │                                               │              │
│ Metadata      │ Tab 1: Assets                                 │ Missing reqs │
│ Destinations  │ Tab 2: Docs                                   │              │
│ Validation    │ Tab 3: Canonical metadata                     │ Validation   │
│ Activity      │ Tab 4: Platform payloads                      │ warnings     │
│               │ Tab 5: Review & execute                       │              │
│               │                                               │ Destinations │
│               │                                               │ IG FB X YT DK│
└───────────────┴───────────────────────────────────────────────┴──────────────┘
```

---

## 4. Detailed component map

## 4.1 Top bar

### Components

- `ReleaseSelector`
- `SaveDraftButton`
- `GenerateWithAIButton`
- `SubmitForApprovalButton`
- `PublishNowButton`
- `ExportPackageButton`

### Behavior

- Save draft is always available
- Generate with AI only creates drafts, never writes externally
- Publish now disabled until validation passes and approval conditions are met
- Export package used especially for DistroKid manual-assisted flow

---

## 4.2 Left rail step navigation

### Sections

- Overview
- Assets
- Docs
- Metadata
- Destinations
- Validation
- Activity

### Behavior

- each step shows completion icon
- steps with missing required fields show warning badge
- clicking a step scrolls the main editor to that panel

---

## 4.3 Overview panel

### Required fields

- release title
- primary artist
- release type
- linked project
- release date
- timezone
- internal owner

### Helpful UI patterns

- status pill (`draft`, `ready`, `blocked`, `approved`, `scheduled`, `published`, `distributed`)
- quick summary cards for number of assets, docs, destinations, and issues

---

## 4.4 Assets panel

### Upload zones

- master audio
- cover art
- teaser clip / reel source
- YouTube main video
- YouTube thumbnail
- caption pack
- metadata sheet
- release bundle

### Asset row fields

- asset title
- linked media asset version
- role
- platform scope (optional)
- current status
- open / replace / relink actions

### UX requirement

The user must be able to select an already-uploaded asset or upload a new one without leaving the screen.

---

## 4.5 Documents panel

### Upload zones

- split sheets
- lyrics / lyric approvals
- rights documentation
- artwork license proof
- release brief
- distributor notes

### Document row fields

- title
- doc type
- trust level
- required vs optional
- open / relink / archive actions

### UX requirement

Docs should flow from the same underlying document library model already used by AI Studio.

---

## 4.6 Canonical metadata panel

### Release-level group

- release title
- artist display
- featuring artists
- release date
- label / imprint
- genre / subgenre
- language
- explicit flag

### Track-level repeater

For each track:

- track number
- track title
- version subtitle
- ISRC
- linked master audio asset
- explicit / clean
- lyrics
- contributor credits
- split references

### Rights group

- songwriter / composer credits
- producer credits
- copyright lines
- publishing info
- rights docs linked

### UX requirement

The metadata panel should support both manual entry and AI-assisted draft fill.

---

## 4.7 Destination mapping panel

### Destination cards

Each card represents one external target:

- Instagram
- Facebook
- X
- YouTube
- DistroKid

### Card fields

#### Instagram
- connection/account
- post type
- caption
- asset selection
- alt text
- scheduled time

#### Facebook
- page connection
- post type
- message
- link URL
- asset selection
- scheduled time

#### X
- account connection
- text body
- attached media
- made_with_ai toggle
- paid partnership toggle
- scheduled time (app-side)

#### YouTube
- channel connection
- video asset
- title
- description
- tags
- category
- privacy status
- thumbnail asset
- scheduled handling strategy

#### DistroKid
- connection/profile placeholder
- export package status
- operator checklist
- completion confirmation

### UX requirement

Every destination card must show whether it is:

- draft only
- approval required
- ready to queue
- blocked by missing metadata
- manual-only

---

## 4.8 Validation panel

### Validation buckets

- missing required fields
- invalid file types or aspect ratios
- missing docs
- platform-specific restrictions
- rights/compliance blockers
- approval blockers

### UX requirement

Validation should be human-readable, not just technical. Example:

- “Instagram image post needs a public-staging-ready JPEG asset.”
- “YouTube upload missing title and category.”
- “DistroKid export missing split sheet.”

---

## 4.9 Review & execute panel

### Summary blocks

- release summary
- destination summary
- scheduled times
- approval state
- AI-generated fields flagged for review

### Actions

- Save draft
- Submit for approval
- Publish selected now
- Queue scheduled publish
- Export DistroKid package

### Execution panel

Once jobs exist, show:

- target platform
- current state
- last attempt
- external ID
- retry button if allowed
- failure note

---

## 5. AI integration points inside the screen

### Allowed AI actions

- generate caption variants
- generate YouTube description draft
- draft X copy from release brief
- summarize documents into metadata suggestions
- detect missing metadata
- draft operator checklist for DistroKid upload

### Disallowed AI actions by default

- direct publish to public platforms without approval
- automatic overwrite of locked metadata
- silent scheduling changes

### Best placement for AI actions

- inline “Generate draft” buttons near caption/title/description fields
- right-rail “Missing data detected” assistant card
- preflight validation helper

---

## 6. Recommended component inventory

### New components

- `ReleaseWorkspaceHeader`
- `ReleaseStepRail`
- `ReleaseAssetMapper`
- `ReleaseDocumentMapper`
- `ReleaseMetadataEditor`
- `DestinationCard`
- `ValidationList`
- `ApprovalStateBanner`
- `ExecutionLogTable`

### Reused components

- existing modal patterns
- existing upload modal ideas from Media Library
- existing connection tags / permission badges
- existing document selection patterns from AI Studio

---

## 7. State model for the UI

### Workspace-level state

- selected release profile
- dirty state
- active step
- validation summary
- selected destinations
- approval state

### Per-destination state

- connection ID
- publish mode
- payload draft
- validation state
- job status
- external response metadata

### Upload state

- in-progress file uploads
- version linkage
- failed upload state
- staging/public URL readiness if needed

---

## 8. Suggested MVP-to-full workflow evolution

### First usable version

- structured release package editor
- asset + doc mapping
- save as draft
- AI draft helpers
- export package for DistroKid
- no direct platform writes yet

### Next version

- Facebook + YouTube direct publishing
- X media + post pipeline
- approval queue
- execution logs

### Later version

- Instagram direct publishing with staging strategy
- deeper retry logic
- advanced analytics and sync-back

---

## 9. Critique prompts for design review

- Is the user always clear on what is missing?
- Does the screen feel like a release-delivery system rather than a generic file manager?
- Is AI present as an assistant rather than a risky autopilot?
- Are platform-specific requirements visible enough?
- Does DistroKid read honestly as manual-assisted until a real API path is confirmed?

---

## 10. Bottom line

If this workspace is built well, it becomes the place where a music manager can go from:

- raw files
- campaign docs
- release metadata
- social copy
- schedule planning

into:

- validated destination payloads
- approved publish jobs
- manual-assisted distribution packages
- persistent operational history

That is the correct product shape for the next layer of `content-creator-center`.
