# Frontend — Next.js

Presentation layer only. Every piece of data comes from the FastAPI service; there are no API
routes, route handlers or server actions performing backend work in this package.

```
src/
├── app/
│   ├── page.tsx                    dashboard (four-column template layout)
│   ├── analyze/page.tsx            upload workspace + processing controls
│   ├── analyses/page.tsx           analysis history
│   └── analyses/[id]/              analysis workspace (player, timeline, analytics, report)
├── components/
│   ├── layout/                     top bar, sidebar, app shell
│   ├── dashboard/                  workflow overview, video library, session, details, predictions
│   ├── video/                      upload dropzone, video player
│   ├── timeline/                   surgical timeline + legend
│   ├── analytics/charts.tsx        Recharts visuals
│   └── ui/                         card, pill, button, stat, tabs primitives
├── hooks/use-api.ts                fetch + polling hooks
├── lib/                            formatting + class helpers
├── services/api.ts                 single typed HTTP client
└── types/api.ts                    types mirroring the FastAPI schemas
```

## Run

```bash
npm ci --legacy-peer-deps
API_PROXY_TARGET=http://127.0.0.1:8000 npm run dev
```

Open <http://localhost:3000>. With `NEXT_PUBLIC_API_BASE_URL` empty the client requests
`/api/*` on its own origin and `next.config.ts` forwards those requests to FastAPI. Set
`NEXT_PUBLIC_API_BASE_URL=https://api.example.com` in production and the client talks to that
origin directly (CORS is configured on the backend).

## Checks

```bash
npx tsc --noEmit     # strict type check
npm run build        # production build
npx vitest run       # component tests
```

## Design system

Dark, near-black surfaces with hairline borders, 18 px cards, 10-13 px type, a single blue
accent (`#2f56f6`) and per-phase colours supplied by the API. Tokens live in
`src/app/globals.css`; layout geometry is expressed with Tailwind arbitrary values so the
composition matches the reference template at 268 / flexible / 322 / 318 px on wide screens
and collapses to a single column on mobile.
