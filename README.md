# Resume Vault

Multi-user, versioned resume manager: per-user accounts, multiple resumes per user, up to three versions per resume, per-resume sharing (private / password / public), and scoped brute-force protection.

## Stack

- Frontend: React 18 + Vite + TypeScript, React Router, Tailwind, Three.js/r3f, Framer Motion
- Backend: Netlify Functions (TypeScript) in `netlify/functions`, layered as handlers → services → repositories/adapters
- Storage: Netlify Blobs (`resumes` store, namespaced keys)
- DB: MongoDB Atlas (`users`, `resumes`, `versions`, `attempts`)
- Hosting: Netlify

## Quick start

```bash
npm install
cd netlify/functions && npm install && cd ../..
cp .env.example .env   # fill MongoDB, JWT_SECRET, optional Turnstile
npm run setup:mongodb
npm run test:mongodb
netlify dev            # http://localhost:8888
```

Self-service registration is enabled by default. Set `ALLOW_SELF_SIGNUP=false` to disable it.

## Migrating an existing single-resume deployment

```bash
BOOTSTRAP_EMAIL=you@example.com \
BOOTSTRAP_PASSWORD_HASH='<bcrypt hash>' \
PASSWORD_HASH='<old global download hash>' \
npm run migrate:multi-user
```

The script creates indexes, a bootstrap user, a legacy resume carrying the old download password, and reassigns existing versions. Legacy blob keys remain readable; new uploads use namespaced keys. Set `LEGACY_RESUME_PUBLIC_ID` to keep a stable share URL.

## Scripts

- `dev` / `build` / `preview`
- `lint` / `typecheck` / `test`
- `setup:mongodb`, `test:mongodb`, `migrate:multi-user`
- `setup:hash`, `verify:hash` (bcrypt helpers for bootstrap passwords)
- `deploy`

## Environment variables

See `.env.example`.

## Architecture

See `docs/MULTI_USER_ARCHITECTURE.md` for the multi-user design (domain model, layers, API, frontend routes, migration).

## License

MIT
