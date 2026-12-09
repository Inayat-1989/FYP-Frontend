# FYP-Frontend

React + Vite + TypeScript frontend for the **E-Voting System for Visually Impaired Voters**.

## Structure

- `src/api/` — Typed REST client targeting `/api/v1/`
- `src/accessibility/` — WebAuthn hardware fingerprint helpers & Web Speech API TTS helpers
- `src/pages/admin/` — Admin Portal (3-layer auth, CSV uploader, data explorer, results)
- `src/pages/voting/` — Guided Pre-Voting Entry & Accessible NA/PA Voting Booth

## Local Dev

```bash
cp .env.example .env
npm install
npm run dev
```
