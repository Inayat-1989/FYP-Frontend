# FYP-Frontend — Accessible E-Voting Web UI

React 19 + TypeScript + Vite 6 frontend for the **E-Voting System for Visually Impaired Voters** (100% local laptop defense deployment).

> **Frontend Rules & Standards**: Read [FRONTEND_STANDARDS_AND_RULES.md](FRONTEND_STANDARDS_AND_RULES.md) before modifying or adding screens, hooks, or API clients.

---

## Implemented Modules

- **Design System & Error Resilience**:
  - `src/styles/theme.css` — High-contrast civic governance palette, responsive layout, KPI cards, inline bar charts, modals, and accessible focus rings.
  - `src/components/ErrorBoundary.tsx` — Top-level crash recovery boundary (`role="alert"`).
  - Catch-all 404 `<NotFoundPage />` for crash-free direct/deep link navigation.
- **Typed API Clients (`src/api/`)**:
  - `client.ts` — Centralized `apiRequest<T>`, `ApiError` (`code`, `accessibleMessage`, `requestId`), `Bearer` + `HttpOnly` cookie auth, `PaginatedResponse<T>`.
  - `accounts.ts` — 3-layer admin auth, sessions, self-PIN rotation, 4-tier RBAC admin CRUD, governance dashboard summary, and immutable audit trail.
  - `elections.ts` — Elections list/create, strict NA-vs-PA reconciliation diagnostics, lifecycle transitions, and status breakdown summary.
- **Admin Portal (`src/pages/admin/`)**:
  - `/admin/login` — Sequential 3-Layer Admin Login Wizard (**Password → Mailpit/SMTP Email OTP with 30s resend timer → Layer-3 PIN**).
  - `/admin` — Role-aware Operations & Governance Dashboard (PostgreSQL-aggregated KPIs & bar charts).
  - `/admin/elections` — Searchable paginated elections console, Create DRAFT modal, live NA-vs-PA reconciliation blocker diagnostics, and confirmed lifecycle transitions.
  - `/admin/accounts` — 4-tier RBAC management (`CREATOR_SUPERUSER` / `SUPER_ADMIN`), PIN reset, unlock, session revocation, activate/deactivate (non-deletable).
  - `/admin/audit` — Searchable, paginated, read-only immutable `AuditEvent` explorer.
  - `/admin/security` — Self-service PIN rotation + active session manager/revoker.
- **Accessible Voting Booth (`src/pages/voting/` & `src/accessibility/`)**:
  - `/vote` — Guided Pre-Voting Fingerprint Entry (`WebAuthn` platform sensor check + Web Speech TTS test).
  - *Next*: Bilingual EN+UR TTS/STT controller (`ADR-021`), 5-zone tactile corner/center keyboard navigation (`ADR-022`), RSA client-side blinding, and wake-word chatbot drawer.

---

## Running & Building

### Inside Docker Compose (Recommended)
From the repository root (`E-Voting-System-For-Visually-Impaired/`):
```bash
docker compose up -d --build
```
- **Frontend UI**: http://localhost:5173
- **Admin 3-Layer Login**: http://localhost:5173/admin/login
- **Mailpit Local OTP Inbox**: http://localhost:8025
- **Verify TypeScript + Production Build**:
  ```bash
  docker exec evoting-frontend npm run build
  ```

### Standalone Local Dev
```bash
cp .env.example .env
npm install
npm run dev
npm run build
```

> **Windows Docker Note**: `vite.config.ts` enables `server.watch.usePolling = true` so live edits hot-reload cleanly inside Docker on Windows.
