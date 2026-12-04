# Custom App

This Next.js app was set up by the Custom Apps platform **without a
database**. It lives in the calcite monorepo under `apps/<slug>/` and is
deployed from the platform UI. If you need PostgreSQL later, see
[Adding a database later](#adding-a-database-later).

## Run it locally

You need Node 24+.

```bash
npm install        # first time: commit the package-lock.json it creates
npm run dev        # http://localhost:3000
npm test           # backend (jest) + frontend (vitest)
```

`.env.local` holds OAuth and session placeholders for local development.

`npm run docker:smoke` builds the production image and boots it the way a
deploy does, with the `/api/health` healthcheck. It needs Docker and
`NPM_TOKEN`.

## Login (QuestionPro OAuth) is off by default

Until the platform can register a QuestionPro callback URL for each app,
login is disabled. Every page is public and the header shows no account menu.
`/api/oauth`, `/api/oauth/callback` and `/api/logout` answer `404`.

To turn login on, set these in the project's App env on the platform, then
redeploy:

- `QUESTIONPRO_OAUTH_ENABLED=true` (exactly `true`; any other value leaves it off)
- `QUESTIONPRO_OAUTH_CLIENT_ID`, `QUESTIONPRO_OAUTH_ENCRYPTION_KEY`,
  `QUESTIONPRO_OAUTH_HOST_URL`
- `QUESTIONPRO_OAUTH_SUCCESS_REDIRECT_URL` and `QUESTIONPRO_OAUTH_REDIRECT_URI`,
  both pointing at the deployed app's address. The redirect URI must be
  registered on the OAuth client.
- `SESSION_PASSWORD` (at least 32 characters: `openssl rand -hex 32`)

The app shell (`ClientAppShell`) renders in the browser only. wick-ui's header
reads `window` while it renders, so it can't be server-rendered.

## Deploying

1. Push your changes to `main` in calcite.
2. In the platform, click **Deploy** on the project. The deploy runs these
   steps:
   - **Build:** a GitHub Actions run in calcite builds this folder's
     `Dockerfile` and pushes the image. Use **View build logs** to follow it
     live. If this folder hasn't changed since the last build, the image is
     reused and the build is skipped.
   - **Start + healthcheck:** the new version starts next to the running one
     and takes traffic once `GET /api/health` answers. Only then is the old
     version stopped.
3. The app is served at `https://<subdomain>.customapps.questionpro.com`.

A failed deploy never takes your running app down. The previous version keeps
serving, and the platform shows the failing step, its error and the last log
lines.

### Rules the build enforces

The build checks this folder's `Dockerfile` before building:

- The base images must be on the allowlist (`node:24-alpine`,
  `node:24-bookworm-slim`).
- The final stage must run as a non-root `USER`.
- No `ARG`/`ENV` may be named like a secret.
- `ADD` may not fetch a URL.
- The image must expose port `3000` and keep `GET /api/health` public (it is
  listed in `PUBLIC_ROUTES`).

The platform sets CPU, memory, network and privilege limits at runtime, so
nothing in this Dockerfile can change them.

### Don't edit `.github/` in calcite

The platform owns `.github/workflows/build-app.yml` and `.github/scripts/`,
and rewrites them whenever a project is created. Your changes there are
overwritten, and they affect every app's build.

## Adding a database later

Turning a database on is one-way. The platform creates the database on your
next deploy and runs `migrate.js` before every deploy after that. **Add the
code below before you deploy.** If `migrate.js` is missing from the image,
the deploy fails with `migrate_script_missing`, and your running version
keeps serving.

1. In the platform, open the project's **Database** tab and click
   **Enable database**.
2. Install the packages:

   ```bash
   npm i drizzle-orm pg
   npm i -D drizzle-kit @types/pg testcontainers @next/env
   ```

3. Add these scripts to `package.json`:

   ```json
   "db:generate": "drizzle-kit generate",
   "db:migrate": "drizzle-kit migrate"
   ```

4. Create `db/schema.ts`:

   ```ts
   import { bigserial, pgTable, text, timestamp } from "drizzle-orm/pg-core";

   // Replace this table with your own schema.
   export const posts = pgTable("posts", {
     id: bigserial("id", { mode: "number" }).primaryKey(),
     title: text("title").notNull(),
     body: text("body").notNull(),
     createdAt: timestamp("created_at", { withTimezone: true })
       .defaultNow()
       .notNull(),
   });
   ```

5. Create `db/index.ts`. It keeps one connection pool across hot reloads:

   ```ts
   import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
   import { Pool } from "pg";

   import * as schema from "./schema";

   declare global {
     // eslint-disable-next-line no-var
     var __customAppsPgPool: Pool | undefined;
   }

   const pool =
     global.__customAppsPgPool ??
     (global.__customAppsPgPool = new Pool({
       host: process.env.DB_HOST,
       port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
       user: process.env.DB_USER,
       password: process.env.DB_PASSWORD,
       database: process.env.DB_NAME,
     }));

   export const db: NodePgDatabase<typeof schema> = drizzle(pool, { schema });
   ```

6. Create `drizzle.config.ts`:

   ```ts
   import { loadEnvConfig } from "@next/env";
   import { defineConfig } from "drizzle-kit";

   loadEnvConfig(process.cwd(), true); // dev mode: reads .env.development

   export default defineConfig({
     schema: "./db/schema.ts",
     out: "./drizzle/migrations",
     dialect: "postgresql",
     dbCredentials: {
       host: process.env.DB_HOST!,
       port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 5432,
       user: process.env.DB_USER!,
       password: process.env.DB_PASSWORD!,
       database: process.env.DB_NAME!,
       ssl: false,
     },
   });
   ```

7. Create `migrate.js` in this folder. The platform runs it before each
   deploy:

   ```js
   const { drizzle } = require("drizzle-orm/node-postgres");
   const { migrate } = require("drizzle-orm/node-postgres/migrator");
   const { Pool } = require("pg");

   async function main() {
     const pool = new Pool({
       host: process.env.DB_HOST,
       port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
       user: process.env.DB_USER,
       password: process.env.DB_PASSWORD,
       database: process.env.DB_NAME,
     });
     try {
       await migrate(drizzle(pool), {
         migrationsFolder: "./drizzle/migrations",
       });
       console.log("Migrations applied");
     } finally {
       await pool.end();
     }
   }

   main().catch((error) => {
     console.error(`Migration failed: ${error && error.message}`);
     process.exit(1);
   });
   ```

8. Ship the migrator in the image. In the `Dockerfile`'s runner stage, add
   these lines before `USER node`:

   ```dockerfile
   COPY --from=builder --chown=node:node /app/node_modules/drizzle-orm ./node_modules/drizzle-orm
   COPY --from=builder --chown=node:node /app/drizzle/migrations ./drizzle/migrations
   COPY --from=builder --chown=node:node /app/migrate.js ./migrate.js
   ```

9. **Local database (optional).** Create `docker-compose.dev.yml`:

   ```yaml
   name: custom-apps
   services:
     postgres:
       image: postgres:17-alpine
       container_name: custom-apps-postgres-dev
       environment:
         POSTGRES_DB: custom_apps_dev_db
         POSTGRES_USER: root
         POSTGRES_PASSWORD: root
       ports:
         - "5432:5432"
       volumes:
         - postgres_dev_data:/var/lib/postgresql/data
       networks:
         - custom-apps-traefik

   volumes:
     postgres_dev_data:

   networks:
     custom-apps-traefik:
       name: custom-apps-traefik
   ```

   Then create `.env.development`. Any local database name works; the
   deployed one appears in the **Database** tab after the first deploy:

   ```bash
   DB_HOST=127.0.0.1
   DB_PORT=5432
   DB_USER=root
   DB_PASSWORD=root
   DB_NAME=my_app_db
   ```

   Start Postgres with `docker compose -f docker-compose.dev.yml up -d`, then
   create the database with
   `docker exec custom-apps-postgres-dev createdb -U root my_app_db`.

10. Run `npm run db:generate` to write the first migration, then
    `npm run db:migrate` to apply it locally. Commit everything and deploy.
    After the deploy, the **Database** tab shows the connection details.
