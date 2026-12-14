# Frontend Standards, Context & Binding Rules (`FYP-Frontend`)

> **MANDATORY READ BEFORE ANY FRONTEND EDIT.**
> This is the binding engineering, UX, visual, and accessibility contract for `E-Voting-System-For-Visually-Impaired/frontend/` (React 19 + TypeScript 5.7 + Vite 6 + React Router 7).
> Complements project-wide invariants in `../AGENTS.md`, `../backend/BACKEND_STANDARDS_AND_RULES.md`, and `../docs/PRODUCTION_ENGINEERING_STANDARDS.md` (`ADR-023`).

---

## 1. Folder Structure & Ownership

```text
frontend/src/
├── api/             # Typed REST clients only (client.ts, accounts.ts, elections.ts, voters.ts, ai.ts)
├── accessibility/   # tts.ts (MP3 audio + playbackRate + digit prewarm), ttsEngine.ts (3-tier Queue TTS), sttEngine.ts (Echo-Safe Half-Duplex STT + wake-word), earcons.ts (Web Audio cues), boothScripts.ts (bilingual narration registry), webauthn.ts (platform FIDO2)
├── components/
│   ├── ui/          # Shared Radix + Tailwind v4 + Motion primitives (Button, Input, SegmentedCodeInput, Card, Badge, Dialog, Drawer, Tabs, Select, Tooltip, Switch, Skeleton, EmptyState, CopyButton, Kbd, Toaster)
│   ├── admin/       # Executive Admin primitives (KpiStatCard, ChartCard/Recharts, DataTable, CommandPalette, HealthPopover, AdminSidebarPreview)
│   ├── booth/       # Accessible Voter Booth primitives (BoothHeader, AudioEqualizer, TtsCaptionStrip, TactileKeybar, BiometricScanRing, VoiceAssistantSheet)
│   └── ...          # ErrorBoundary, ProtectedAdminRoute, StatusBadge
├── context/         # React state providers (AdminAuthContext, ThemeContext, BoothAccessibilityContext)
├── lib/             # Shared utilities (cn.ts)
├── pages/
│   ├── admin/       # Direct-URL only: AdminLoginPage, AdminShell, Dashboard, Elections, Voters/Biometrics, Accounts RBAC, Audit, Security, DesignSystemPreviewPage (/admin/design-system)
│   └── voting/      # Direct "/" entry: GuidedPreVotingPage (Voter Login Booth) + upcoming NA/PA Ballot, Read-Back Confirmation, Receipt
└── styles/          # Tailwind CSS v4 semantic tokens (tokens.css: Light Institutional, Admin Dark, Voter AAA High-Contrast + 100/125/150% scale), Framer Motion presets (motion.ts), legacy theme.css (layered cleanly until Phase 2 migration)
```

---

## 2. Voter Portal Entry, Isolation & Zero Developer Clutter

1. **Direct Voter Login at `/`**:
   - `/` MUST render the **Accessible Voter Login Booth** directly (single unified CNIC → eligibility → built-in fingerprint flow).
   - `/vote` redirects cleanly to `/`.
   - **NEVER** render a 2-card "Voter vs Admin" landing page.
   - **NEVER** show any link, card, badge, or button pointing to the Admin Portal anywhere on `/` or any voter screen (including `NotFoundPage`).
   - Admin Portal is accessible **ONLY via direct URL** (`/admin` or `/admin/login`).
2. **Zero Developer / Technical Clutter in Voter UI**:
   - **NEVER** display `ADR-011`/`ADR-021`/`ADR-022`, Sprint numbers, backend status tags, `WebAuthn Sensor` technical labels, `Dev / Demo Fingerprint Simulator` buttons, or raw error codes/`request_id` on voter screens.
   - Keep testing instructions & dev credentials in chat/docs — NEVER inside the voter UI.

---

## 3. Visual Design System & Color Palette (Unified Civic Emerald & Crisp Porcelain)

1. **Unified Civic Emerald & Crisp White System (Binding — Tailwind CSS v4 + Radix UI + Motion + Recharts)**:
   - **Light Institutional (Default for Admin & Voter Booth)**: Crisp light neutral canvas (`#F8F9FA`), pure white sidebar & cards (`#FFFFFF`) with crisp `1px` neutral hairline borders (`#E4E7EC` / `#D0D5DD`), neutral charcoal ink (`#101828`, `#475467`, `#667085`), and **Pakistani Civic Emerald (`#046A38` / hover `#03542C`)** as the sole primary brand accent & institutional booth header.
   - **Admin Dark Mode (`[data-theme="dark"]`)**: Deep obsidian-pine (`#0C110E`) canvas, `#111814` sidebar, `#151E19` cards, luminous emerald (`#10B981`) brand accents — scoped strictly to `/admin/*` routes.
   - **Voter AAA High-Contrast Mode (`[data-contrast="high"]`, toggled via `H`)**: True pure black (`#000000`) canvas, stark white (`#FFFFFF`, 21:1) typography & `2px` structural borders, and signal gold (`#FFD60A`) primary actions & focus rings for low-vision / photophobic voters.
   - **Live Text Scaling (`html[data-scale="100" | "125" | "150"]`)**: Applied directly to root `<html>` (`16px` / `19px` / `22px`) via Zoom Out (`-`) and Zoom In (`+`) controls so every `rem`-based English and Urdu (`Gulzar`) element scales smoothly together without overflow.
   - **Strict Font Consistency Rule (Binding — Zero Mixed Fonts)**:
     - **English & All Digits/Tables/CNICs/Timers**: **`Inter`** (`400`, `500`, `600` ONLY — NEVER `800`/`900` extrabold, NEVER mix extra display or monospace fonts onto UI chrome/labels/CNICs; use `tabular-nums` built into `Inter`).
     - **Urdu**: **`Gulzar`** (authentic Pakistani **Nastaliq**, strictly true `400` weight with `font-synthesis: none` so strokes remain graceful and never faux-bold or Arabic-blocky).
     - Both self-hosted via `@fontsource/*` (100% offline, zero CDN calls per `ADR-020`).
   - **Strict 2-Radius Architectural Geometry Rule (Binding — Zero Blobby/Mixed Shapes)**:
     - **`6px` (`--radius-control`)**: ALL buttons, inputs, selects, badges, tabs, nav items, alerts, and keycaps — **NEVER** use `rounded-full` pills on badges/buttons/tags.
     - **`8px` (`--radius-card` / `--radius-modal`)**: ALL cards, panels, tables, modals, popovers, and drawers — **NEVER** use blobby `16px`/`22px` corners.
     - Purposeful snappy motion (`150–240ms`), `1.75px`-stroke Lucide icons, double high-contrast `:focus-visible` rings, and full `prefers-reduced-motion` support.
   - **Minimalist Copy, Clean Errors & Zero Verbose UI Clutter (Binding)**:
     - Keep all UI headings, labels, and buttons short and direct (`E-Voting Admin Panel`, `Sign In`, `Verify`, `Save`, `Cancel`). Avoid long sentences, explanatory paragraphs, or redundant subtitles on forms and cards.
     - **Plain-Language User Errors Only**: Never display raw machine error codes (`INVALID_PIN`, `HTTP_401`), `request_id` UUIDs, or technical JSON `details` on auth/login or user-facing error banners — show clean human messages only (e.g., *"The PIN code was incorrect."*).
     - **Dynamic Year & Generic Placeholders**: Never hardcode an election year like `2026` in fallback headings (derive dynamically from current year / active election), and use generic placeholders (`xxxxx-xxxxxxx-x`) rather than hardcoded demo CNICs in production UI.
     - Never expose internal security/architecture labels (`3-Layer Administrative Auth`, `ADR-013`, `PostgreSQL 16`, etc.) or advertise how many verification steps exist upfront on `/admin/login` — reveal each step only when needed, with minimal labels (`Sign In` → `Verification Code` → `Security PIN`).
     - Detailed step-by-step voter explanations belong in **spoken TTS scripts** (`boothScripts.ts`), not visual walls of text.
   - **Forbidden**: No mismatched generic royal-blue/slate-900 boilerplate templates, no `font-weight: 800/900`, no mixed English fonts on the same page, no bubbly circular pills (`rounded-full`) on badges/buttons, no thick `3px+` clunky input borders, and no lengthy UI prose or step-revealing auth banners.
2. **Viewport Fit & Layout**:
   - The primary input (`#voter-cnic-entry`) AND its primary submit button MUST both fit completely inside a standard laptop viewport (`100vh`) on page load without cutoff, and explicitly scroll into centered view (`scrollIntoView({ block: "center" })`).
3. **Default Language = Urdu (`ur`)**:
   - Every voter screen defaults to **Urdu (`ur`, `dir="rtl"`)** on load.
   - Pressing **`Tab`** anywhere on a voter screen instantly toggles **Urdu (`اردو`) ↔ English**, speaks the language switch aloud, and preserves input focus.

---

## 4. Zero-Silence 3-Tier Priority Queue TTS Contract (Binding)

> **Nothing on a voter screen happens in silence.** The voter interacts through headphones and must always know: *(1) what button/key they pressed, (2) what just happened or changed, (3) what is currently on screen / latest error, and (4) what to do next.*

1. **Always Use `TtsQueueEngine` (`src/accessibility/ttsEngine.ts`) + `boothScripts.ts`**:
   - Never call raw `window.speechSynthesis` directly inside voter page components.
   - Never pass Urdu script to an English-only Windows SAPI voice (it skips Urdu and reads only ASCII digits). Always play native Urdu/English MP3 audio via backend `POST /api/v1/voters/auth/tts/` (with in-memory Blob URL caching and `prewarmDigitClips()` for `0`–`9`).
2. **3-Tier Priority Queue Rules**:
   - **Tier 1 (`CRITICAL`)**: Errors, eligibility rejections, fingerprint scan prompt, `Esc` clear, `Tab` language switch, session verification/expiry. Interrupts current audio immediately, clears superseded pending items, and promotes errors/statuses to `latestContext` (`rememberAsLatest: true`).
   - **Tier 2 (`ACTION`)**: Button clicks, digit echo (`0`–`9`), backspace echo, milestones (`5`, `12`, `13` digits), invalid key warnings, `"Verify button pressed — checking your CNIC..."`. Immediately interrupts `AMBIENT` repeats for snappy feedback; coalesces rapid repeated keys (`coalesceKey`) so fast typing never lags behind.
   - **Tier 3 (`AMBIENT`)**: Continuous idle repeat loop (enabled by default, 5-second pause after audio ends; pauses while actively typing and resumes after 5 seconds idle). Repeats `latestContext` whenever an active error/status exists; otherwise repeats the page's structured **3-Part Default Narration** (`[Current Screen & Status] + [Next Action] + [Shortcut Cues]`).
3. **Zero-Silence Key & Button Rules**:
   - Every keystroke (`0`–`9`, `Backspace`, invalid letters/symbols, max-length digit) and every button click (Submit, Language toggle — even when already selected, Repeat, Clear, Sign Out) MUST enqueue clear bilingual audio feedback.
   - **Never Reuse `Esc` to Silence Audio**: `Esc` is strictly **Back / Cancel / Clear** (never stops continuous audio guidance).
   - **`R`** immediately repeats the latest active message (`latestContext ?? defaultMessage`) — works even while focused inside numeric inputs.
4. **Hands-Free Chrome Booth Mode (FYP Defense Demo)**:
   - On normal Chrome tabs, if fresh-tab autoplay is blocked (`NotAllowedError`), the first keypress or click unlocks audio without swallowing the typed digit.
   - For 100% hands-free kiosk demos on Windows, launch Chrome with:
     `start chrome --autoplay-policy=no-user-gesture-required http://localhost:5173/`
5. **Default-On Echo-Safe Half-Duplex STT, Mute/Volume, Speeds (`0.5x–2x`) & Earcons (`ADR-021`)**:
   - **Default-On Microphone**: `SttVoiceEngine` (`src/accessibility/sttEngine.ts`) starts automatically on voter booth mount in continuous Echo-Safe Half-Duplex mode (`ur-PK` / `en-US`, auto-synced with `Tab`) so completely blind voters never need to locate a mic button first. It binds directly to `TtsQueueEngine.subscribe()` to **auto-pause mic capture while TTS speaks** and resume after a `250ms` guard window (zero echo loops). Users can pause/resume anytime via `M` or the Mic button.
   - **Voice Controls (Mute, Volume & Speed)**: Voter booth header MUST provide dedicated **Mute/Unmute**, **Volume Down / Volume Up (`20%–100%`)**, and **4 Playback Speeds (`0.5x`, `1x`, `1.5x`, `2x`)** applied live to currently playing audio (`activeAudio.playbackRate` with `preservesPitch = true`, `activeAudio.volume`, `activeAudio.muted`). Every control change speaks concise bilingual confirmation (except Mute, which silences immediately).
   - **Acoustic Earcons & Privacy**: Paired with soft Web Audio API earcons (`earcons.ts`: `mic-open`, `mic-close`, `confirm`, `error`, `tick`). All STT transcripts stay strictly ephemeral in memory — **zero** ballot transcript persistence or logging (`ADR-012` / `ADR-021`).

---

## 5. Unbreakable Input Focus & Platform Biometrics (`ADR-011`)

1. **Always-Focused Primary Input**:
   - Mount `#voter-cnic-entry` immediately on frame 1 (never gate behind a loading spinner).
   - Enforce focus via `useLayoutEffect`, post-paint retries, `window.focus` / `pageshow` / `visibilitychange`, blur snap-back on blank-space clicks, and global digit/backspace/enter capture so typing `0`–`9` works immediately even if browser chrome held focus.
2. **Platform-Locked WebAuthn (`src/accessibility/webauthn.ts`)**:
   - Always pass `authenticatorSelection.authenticatorAttachment = "platform"`, `userVerification = "required"`, `transports: ["internal"]`, and WebAuthn Level 3 `hints: ["client-device"]` so Windows jumps directly to **Windows Hello Fingerprint** instead of USB security key or phone QR passkey prompts.
   - If `options.has_hardware_biometric === false`, speak/display that laptop fingerprint enrollment is required instead of opening a broken external passkey popup.

---

## 6. TypeScript, Admin Portal API & Security Rules

1. **Strict TypeScript Always**: `"strict": true`, `"noUnusedLocals": true`, `"noUnusedParameters": true`. Zero `any` for API responses. Every change MUST pass `docker exec evoting-frontend npm run build` (`tsc -b && vite build`) with **0 errors**.
2. **Centralized Clients**:
   - Admin calls go through `apiRequest<T>()` (`src/api/client.ts`) with `credentials: "include"` + Admin Bearer token (`evoting_admin_access_token`).
   - Voter booth calls go through isolated `voterApiRequest<T>()` (`src/api/voters.ts`) with Voter Bearer token (`evoting_voter_access_token`) — never mix Admin and Voter tokens.
   - Admin pages render structured backend `ApiError` (`accessibleMessage`, `details`, `code`, `requestId`) via `<ErrorBanner />`, use `PaginatedResponse<T>` (`10 / 25 / 50 / 100`), enforce 4-tier RBAC UI gating, and **never render Delete buttons** for protected entities (`US-003`).
3. **Direct-Link Resilience**: Root `<ErrorBoundary>` + catch-all `<Route path="*" element={<NotFoundPage />} />` + route-scoped `AdminAuthContext` (zero unauthenticated 401 console noise on public voter routes).
4. **Docker + Windows Vite Polling**: `vite.config.ts` MUST keep `server.watch: { usePolling: true, interval: 300 }` and `/api` proxied to `VITE_API_PROXY_TARGET`.

---

## 7. Mandatory Frontend Verification Checklist

1. `docker exec evoting-frontend npm run build` (`tsc -b && vite build`) passes with **0 errors**.
2. Live browser check on `http://localhost:5173/` confirms Pakistani Green & White palette, auto-focused `#voter-cnic-entry` + submit button completely visible in viewport, native Urdu `POST /api/v1/voters/auth/tts/` returning `200 audio/mpeg`, zero-silence digit/error/clear queue narration, `Tab` Urdu ↔ English switch retaining focus, and **0 uncaught console errors**.
