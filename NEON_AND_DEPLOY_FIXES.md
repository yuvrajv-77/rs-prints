# Neon Egress, Asset Storage & CI/CD Deployment Fixes

Summary of the diagnostics, data migrations, and code changes completed on **2026-11-25** for the **RS Prints** Neon project (`misty-truth-23170531`), Vendure backend, and GitHub Actions deployment pipeline.

---

## 1. Neon Free-Tier Bandwidth & Polling Fix

### What was happening
* Neon project `RSPrints` (`misty-truth-23170531`, `aws-ap-southeast-1`, Postgres 18) reached **4.65 GB / 5.00 GB** monthly public network transfer and **129.9+ hours** of continuous compute uptime within 5–6 days of creation (`2026-11-19`).
* Live `pg_stat_user_tables` checks showed `job_record` receiving **6.8M–7.37M+ sequential scans** (~11.6–24 scans/second continuously) and `scheduled_task_record` receiving **56k–61k+ sequential scans**, preventing Neon's idle scale-to-zero from ever triggering.
* **Root cause:** `DefaultJobQueuePlugin` defaults to `pollInterval: 200` ms across all active queues (`send-email`, `update-search-index`, `apply-collection-filters`, `clean-sessions`) with `keepJobsCount: 1000`, and `DefaultSchedulerPlugin` defaults to `manualTriggerCheckInterval: 10_000` ms.

### Changes made (`apps/server/src/vendure-config.ts`, commit `d95095b`)
* Configured `DefaultSchedulerPlugin.init` with `manualTriggerCheckInterval: 60_000` (60 seconds).
* Configured `DefaultJobQueuePlugin.init` (keeping `useDatabaseForBuffer: true`):
  * Lowered `keepJobsCount` to `50`.
  * Set per-queue `pollInterval`:
    * `send-email`: `10_000` ms (10s)
    * `update-search-index` and `apply-collection-filters`: `15_000` ms (15s)
    * Other queues: `30_000` ms (30s)

### Verified result
* Live 10-second `pg_stat_user_tables` check after deployment showed `job_record` dropped to **`+2` sequential scans / 10s** (~98% reduction) and `scheduled_task_record` to **`+0` / 10s**.

---

## 2. Production Asset Images 404 Fix (Windows `\` vs Linux `/`)

### What was happening
* Product and dashboard images worked on local Windows dev (`localhost:3000`) but returned **`404 Resource not found`** on the Linux Oracle server (`rs-prints-api.duckdns.org`).
* **Root cause:** Initial asset uploads from Windows caused Vendure's `HashedAssetNamingStrategy` and `S3AssetStorageStrategy` (`node:path.join`) to store Windows backslashes (`\`) in both Postgres (`asset`, `search_index_item`) and Neon Object Storage (`assets-bucket`) keys (e.g., `preview\04\...png`). On Linux, `path.join` preserves `/`, so requests for `/assets/preview/04/...` missed the `\`-keyed objects in S3.

### Changes made
1. **Live Neon Object Storage (`assets-bucket`) migration:**
   * Server-side copied all **266** backslash-keyed objects to POSIX forward-slash (`/`) keys via S3 `CopyObjectCommand` (`copied=265`, `already_present=1`, original keys retained as backup).
2. **Live Postgres path update:**
   * Replaced `\` with `/` in **55** `asset` rows (`source` and `preview`) and **139** `search_index_item` rows (`productPreview`).
3. **Permanent prevention (`apps/server/src/vendure-config.ts`, commit `c48ec65`):**
   * Added `PosixHashedAssetNamingStrategy` (extending `HashedAssetNamingStrategy`) so `generateSourceFileName` and `generatePreviewFileName` always store `/` in Postgres.
   * Added `configurePosixS3AssetStorage` wrapping `configureS3AssetStorage` (preserving `instanceof S3AssetStorageStrategy` for `AssetServerPlugin`) so all S3 read/write/delete/exists/`getObjectParams`/`toAbsoluteUrl` calls normalize `\` to `/` regardless of OS.

### Verified result
* Direct test against `https://rs-prints-api.duckdns.org/shop-api` and asset preview URLs returned **`200 OK` (`image/png`)**, and images displayed in both the production Vendure Dashboard and storefront.

---

## 3. Cloudflare / pnpm CI Build Fix

### What was happening
* Builds failed during dependency installation with `ERR_PNPM_IGNORED_BUILDS` for `canvas@3.2.3` (pulled in as an optional dependency of `fabric`).
* **Root cause:** `pnpm-workspace.yaml` contained the unresolved placeholder `canvas: set this to true or false`.

### Changes made (`pnpm-workspace.yaml`, commit `0cfd70b`)
* Set `canvas: false` under `allowBuilds` (browser-side Fabric.js does not require native `node-canvas` C++ compilation).
* Verified locally with `CI=true pnpm install --frozen-lockfile`.

---

## 4. GitHub Actions Deployment Pipeline Fix

### What was happening
* The `Production CI/CD Pipeline` workflow (`.github/workflows/deploy.yml`) was failing at **Step 12 (`Deploy and Restart on Oracle VM`)** with `ERR_PNPM_OUTDATED_LOCKFILE` because `apps/storefront/package.json` on the Oracle VM was stale compared to the updated `pnpm-lock.yaml`, preventing the new `vendure-config.ts` changes from deploying.

### Changes made (`.github/workflows/deploy.yml`, commit `c48ec65`)
* Added `apps/storefront/package.json` to the `deploy.tar.gz` archive in **Package Production Build**.
* Ensured `$TARGET_DIR/apps/server` and `$TARGET_DIR/apps/storefront` exist and copied `apps/storefront/package.json` alongside the root and server manifests before running `pnpm install --prod --frozen-lockfile`.
* Verified `Production CI/CD Pipeline` run `45585479975` completed with `success` and `apps/server` passed `tsc --noEmit`.

---

## 5. Notes & Reference

* **Moving a Neon project (for future reference):**
  * Moving between Neon accounts/orgs (same region/Postgres version): use **Project Settings → General → Transfer project** (or a **Claim link**). Monthly usage moves with the project.
  * Moving into a brand-new Neon project: create the project & bucket in a supported Object Storage region, freeze writes, run `pg_dump -Fc` / `pg_restore --no-owner` using **direct (unpooled)** connection strings (no `-pooler`), and sync Object Storage buckets via `aws s3 sync` (two-step) or `rclone copy` (`force_path_style = true`).
* **Security reminder:** Rotate `DATABASE_URL`, `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`, `COOKIE_SECRET`, `SUPERADMIN_PASSWORD`, and `SMTP_PASS` if any live values were previously shared in chat or logs.
