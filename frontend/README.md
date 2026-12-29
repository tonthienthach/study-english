# study-english frontend

Next.js app (App Router) deployed to Cloudflare Workers through OpenNext. Read [AGENTS.md](AGENTS.md) before changing code:
this Next.js version differs from older ones. Architecture: [docs/architecture/floor-plan.md](../docs/architecture/floor-plan.md).

## Run locally
Needs Node 24.15 or later and the backend running on port 3000.

```bash
npm install
cp .env.example .env.local   # leave the Supabase values empty to work without login
npm run dev -- -p 3001       # http://localhost:3001, the origin the backend allows by default
```

## Check
```bash
npm run lint
npm run typecheck
npm test          # Vitest + Testing Library, tests sit next to the code
npm run build
```

Deployment: [deploy/README.md](../deploy/README.md).
