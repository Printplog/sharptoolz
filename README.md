# DocsMaker (SharpToolz frontend)

DocsMaker is the web frontend for SharpToolz. It is a single-page app where users sign in, pick document templates (SVG based), fill in the fields, preview and export them, and manage a wallet and support chat. It also has an admin area (dashboard, templates, tool builder, countries) and a public API-docs/embed page. It talks to a separate SharpToolz backend over REST and WebSockets.

**Tech stack:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, Radix UI / shadcn-style components (`components.json`), React Router 7 with file-based routes (generouted), TanStack Query, Zustand, React Hook Form + Zod, Vitest + jsdom for tests, ESLint 9.

## Prerequisites

- **Node.js 22** (the Dockerfile builds with `node:22-alpine`).
- **pnpm 11.17.0**, the version the Dockerfile uses to match `pnpm-lock.yaml`. Enable it with `corepack enable && corepack prepare pnpm@11.17.0 --activate`.
- **Git**.
- **The SharpToolz backend API running and reachable.** The frontend has no data of its own. The example env file points at `http://127.0.0.1:8137/api` (REST) and `127.0.0.1:8137` (WebSocket), so start the backend on that port or change the variables below.

The repo also contains a `package-lock.json`, but pnpm is the package manager the project builds with (see `Dockerfile` and `pnpm-workspace.yaml`). Use pnpm.

## Setup

1. Clone and enter the repo:

   ```bash
   git clone https://github.com/Abmichael01/docsMaker.git
   cd docsMaker
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

   `pnpm-workspace.yaml` allows the `esbuild` and `msw` install scripts, which Vite and the test suite need.

3. Create your environment file from the example, then edit the values:

   ```bash
   cp .env.example .env.local
   ```

   Never commit the real env file or any keys.

4. Start the development server:

   ```bash
   pnpm dev
   ```

   Vite prints the local URL, normally http://localhost:5173 (Vite's default; the repo does not set a port). Make sure the backend is running first.

### Environment variables

All variables are read by Vite and must start with `VITE_`. Only the first four are listed in `.env.example`.

| Name | Purpose |
| --- | --- |
| `VITE_PUBLIC_API_URL` | Base URL of the backend REST API (the `/api` path of the backend). |
| `VITE_WS_URL` | Host (and port) of the backend WebSocket server, used for live wallet, presence and support-chat updates. |
| `VITE_GA_MEASUREMENT_ID` | Google Analytics measurement ID for visitor tracking. |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID for "Sign in with Google". |
| `VITE_FERNWAY_APP_URL` | Optional. Base URL of the Fernway app used by the Fernway tool themes. Not in `.env.example`. |

In development the app keeps `localhost` and `127.0.0.1` consistent between the page and the API so login cookies are sent (see `src/api/resolveApiBaseUrl.ts`). Open the app on the same loopback host name your env file uses.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the Vite dev server with hot reload. |
| `pnpm build` | Type-check (`tsc -b`) and create the production build in `dist/`. |
| `pnpm preview` | Serve the built `dist/` folder locally to check it. |
| `pnpm lint` | Run ESLint on the whole repo. |

There is no `test` script in `package.json`. Vitest is installed and configured in `vitest.config.ts`, so run the unit tests with:

```bash
pnpm exec vitest run
```

Test files live next to the code (`*.test.ts(x)`) and in `src/__tests__/`. The `packages/` folder is excluded from this run.

### Lint configuration

ESLint is configured in `eslint.config.js` (flat config). For stricter type-aware rules, switch `tseslint.configs.recommended` to `recommendedTypeChecked` or `strictTypeChecked` and set `parserOptions.project` to `['./tsconfig.node.json', './tsconfig.app.json']` with `tsconfigRootDir: import.meta.dirname`. You can also add `eslint-plugin-react-x` and `eslint-plugin-react-dom` for React-specific rules.

## Project structure

```
.
├── src/
│   ├── main.tsx, App.tsx, router.ts   App entry and router setup
│   ├── pages/                         File-based routes: (site) public pages, (user) dashboard, auth, admin, embed, api-docs
│   ├── components/                    UI components: Admin, Api, Auth, Dashboard, Site, and shared ui/
│   ├── layouts/                       Page layouts such as the protected (logged-in) layout
│   ├── api/                           Axios client, endpoint definitions, wallet and referral API calls
│   ├── hooks/                         Reusable hooks, including WebSocket and SVG form hooks
│   ├── store/                         Zustand stores (auth, chat, dialogs, forms, wallet, SVG editor)
│   ├── lib/                           Helpers: auth session, query client, constants, utils
│   ├── types/                         Shared TypeScript types
│   ├── docs/                          Built-in SVG editor documentation content
│   └── __tests__/                     Test setup and unit tests
├── public/                            Static files (images, manifest, embed scripts)
├── packages/sharptoolz-sdk/           JavaScript SDK and hosted-form loader for the SharpToolz API (see its own README)
├── scripts/                           Developer helper scripts for SVG annotation analysis
├── Dockerfile                         Production image (build with pnpm, serve with `serve`)
├── vercel.json                        Vercel redirects, headers and SPA rewrite
├── vite.config.ts                     Vite config (React, Tailwind, generouted, `@` alias to `src/`)
├── vitest.config.ts                   Test config
└── .env.example                       Template for environment variables
```

## Deployment

**Docker.** The `Dockerfile` has two stages. The first uses Node 22 and pnpm to install with `--frozen-lockfile` and run `pnpm build`. The second copies `dist/` into a small Node image and serves it with `serve -s dist -l 3000`, so single-page routes fall back to `index.html`. It exposes port 3000. `VITE_PUBLIC_API_URL` and `VITE_WS_URL` are passed as build arguments, because Vite bakes them into the bundle at build time:

```bash
docker build \
  --build-arg VITE_PUBLIC_API_URL=https://your-backend.example.com/api \
  --build-arg VITE_WS_URL=your-backend.example.com \
  -t docsmaker .
docker run -p 3000:3000 docsmaker
```

The Dockerfile comments say it is meant for Dokploy. It does not pass `VITE_GA_MEASUREMENT_ID` or `VITE_GOOGLE_CLIENT_ID`, so add matching `ARG`/`ENV` lines if you need them in the image.

**Vercel.** `vercel.json` defines host-based redirects for `/api-docs`, security headers for `/embed`, and a rewrite of all routes to `/index.html`. Set the `VITE_*` variables in the Vercel project settings.
