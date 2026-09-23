# P5-MVP-03A — Beta Gateway deployment preparation

Date: 2026-09-23. Base: `dc7814e777ebce747939884682d0e1a05bfa3a4b`, tag `p5-beta-gateway-safety-pass`, branch `p1-ai-quality-spike`.

**Preparation only. B0-1 remains OPEN.** No host, volume, domain, certificate, public listener, account or cloud resource was created. No OpenAI inference, real key loading or purchase. B0-2 authentication, quota, concurrency and provider semantics are unchanged; deployment-only path validation, bind evidence and shutdown extraction were added. B0-3 signing and B0-4 disclosure remain separate work.

## 1. Decision and exact artifact

Recommend **one Render native Node web service, Singapore, 0.5 CPU / 512 MB paid compute (`0.5c-512mb`, formerly Starter), one 1 GB persistent disk**, Hobby workspace. Fixed small compute cost, managed HTTPS and a disk restricted to one instance fit this implementation. This is a recommendation, not purchase authorization. Singapore is currently supported; Render does not directly move an existing service to another region, so a later region change requires a new service/resource and data migration. Choose Singapore at creation. [Compute plans](https://render.com/docs/compute-plans), [regions](https://render.com/docs/regions).

`npm run gateway:build` creates **`dist/beta-gateway/<artifactId>/`**. Deploy only this directory's manifest-listed files plus `artifact.json`, not the app repository or its working tree. A future operator will publish these files to an approved private artifact repository and manually select its immutable commit in Render; that publication/push is NOT performed here. [`deploy/gateway/render.yaml`](../deploy/gateway/render.yaml) is copied into the artifact root as the single Render specification.

| Component | Exact content / command |
| --- | --- |
| Application | CommonJS JS compiled from `src/server/runGateway.ts`, local admin `scripts/betaToken.ts`, their allowlisted server/contracts/mock dependencies |
| Entry | `node app/src/server/runGateway.js`; no Metro, Expo, ts-node or TypeScript at runtime |
| Production dependencies | `better-sqlite3@13.0.3`, transitive `node-addon-api@8.9.2`; lock includes root lock's registry integrity hashes |
| Runtime requirement | better-sqlite3 requires Node >=22. This artifact deliberately supports Node 24 (`>=24 <25`) |
| Host version pin | `.node-version` = **24.21.0**, current published Node 24 LTS release; local validation runtime = **24.15.0**, not the target patch |
| Host build | `SKIP_INSTALL_DEPS=true`; then the Blueprint build command runs exactly `npm ci --omit=dev --ignore-scripts --no-audit --no-fund && node check.cjs` |
| Host start | `node app/src/server/runGateway.js` directly, one process, no PM2 cluster/workers |
| Admin tools | Compiled token CLI, `backup.cjs create SOURCE OUTPUT.sqlite`, `backup.cjs verify SOURCE` |
| Identity | SHA-256 of `artifact.json` = directory ID. Manifest records base commit, compiler version, source hashes and every payload file hash |
| Exclusions | No APK, Android code, `.env`, issued tokens, operational DB, audio, P1B artifacts, logs, development verification HTTP server, source maps or `node_modules` |

The build consumes existing local TypeScript 6.0.3; no package download. Source hashes bind every input and `sourceRevision` records HEAD at build time. No timestamp is included. Rebuilds with identical inputs and revision produce identical files/manifest. This is application-artifact reproducibility, **not a byte-identical host OS/container guarantee**. Recheck the Node security patch before first deployment; changing the pin requires a new artifact and validation. [Node release](https://nodejs.org/en/blog/release/v24.21.0), [Render version pinning](https://render.com/docs/node-version).

Docker is not required for the selected **Render native Node runtime** path. The artifact contains portable JS, its production-only lock and no Windows `node_modules`. Render Linux runs `npm ci`, installing `better-sqlite3@13.0.3`; that package includes upstream Linux x64/arm64 and musl prebuilds, with `node-addon-api@8.9.2` as its only runtime dependency. No separate OS package is known to be required. The local Docker executable exists but its daemon is unavailable, and WSL enumeration is inaccessible; no image/package was downloaded. Linux native-addon loading and Node 24.21.0 execution remain deployment gates. `check.cjs` validates file hashes and opens an in-memory SQLite database without network or secrets.

## 2. Runtime map and filesystem writes

```mermaid
flowchart LR
  A[Android: GatewayAiProvider + per-tester credential] -->|HTTPS 443, multipart or JSON| E[Render managed TLS ingress]
  E -->|internal HTTP, PORT 10000| G[One Node Gateway process]
  G -->|authenticate + atomic quota reservation| D[(Persistent SQLite under /var/data)]
  G -->|HTTPS, server key, bounded timeout| O[OpenAI transcription / Responses]
  G --> L[Safe metadata to stdout / host logs]
```

The diagram is the proposed deployment. **Today Android still uses `http://127.0.0.1:3000`** and the developer gateway; independent beta networking has not been proven.

| Boundary | Actual source behavior |
| --- | --- |
| Listener | `runGateway.ts`: `BETA_BIND_HOST` default `127.0.0.1`, `PORT` default 3000; deploy explicitly sets `0.0.0.0:10000` |
| HTTP routes | GET `/health`, `/readiness` (also `/api/v1/health`, `/api/v1/readiness`); authenticated GET `/api/v1/access`; authenticated POST `/api/v1/transcribe`, `/generate-answer`, `/analyze-practice` under `/api/v1` |
| Health / readiness | Health = process alive. Readiness checks local safety config, correct/open store, server key presence and live authorization. No provider probe/inference |
| Uploads | Bounded RAM buffers; parsed audio sent using Blob/FormData. Beta HTTP path writes no upload/temp audio files |
| Upstream | `serverOpenAiAdapters.ts`: gpt-transcribe transcription, gpt-5.6-luna Responses generation/analysis, `https://api.openai.com/v1`; models unchanged |
| Secret source | Process environment `OPENAI_API_KEY` only in live mode; no dotenv loader. No HTTP admin credential exists |
| Logs | stdout safe request ID, operation, pseudonymous record ID, outcome, latency, byte count. Host log retention/access is a separate operator responsibility |
| Shutdown | SIGINT/SIGTERM: stop accepting connections, close SQLite after HTTP drain; force exit after **5 seconds**. An active 45-second upstream may be interrupted and remain charged; no quota refund |

The shutdown coordinator is idempotent and has focused coverage for admission stop, store close after the HTTP close callback, and the five-second hard exit. Windows cannot establish actual Render/Linux signal delivery; that remains part of P5-03B Linux runtime smoke.

**EPHEMERAL:** request/audio/JSON buffers, provider response text, rate-per-minute map, per-token/global concurrency counters, process memory, filesystem outside the mount. Never rely on these across restart.

**PERSISTENT:** `/var/data/just-speak/gateway.sqlite`, its `-wal` and `-shm` siblings when present; backups under `/var/data/just-speak/backups/`. DB stores token hashes/IDs/labels/creation/revocation/overrides; UTC-day per-token ASR/LLM and global attempt counts; per-attempt request/token IDs, operation, timestamp, safe outcome. No uploaded audio, transcript, full prompt or answer is stored there. Tables accumulate; no pruning job exists. Inspect disk use weekly; alert at 70%, act before 85%.

**SECRET:** server OpenAI key; operator host/Git/SSH credentials outside this app; newly issued tester bearer token until delivered. Server DB contains no reusable plaintext token but its metadata/backups remain private. OS-protected Android bearer storage does not turn a tester credential into a server secret.

## 3. Persistence and single-instance contract

`BetaStore` uses **better-sqlite3 13.0.3**. Live config requires absolute `BETA_PERSISTENT_ROOT` and `BETA_STORE_PATH`, with the DB strictly below the declared root; the Blueprint fixes these to `/var/data` and `/var/data/just-speak/gateway.sqlite`. Relative `.local-beta` live paths fail closed. `runGateway` creates the DB parent (mode 0700) and opens/creates the DB only at runtime. Proposed start command sets `umask 077`. Keep the whole DB directory on the same **local/block persistent filesystem**, not a network-shared SQLite volume.

- Application ID `0x4a4d4247`; unrelated tables/other application IDs rejected. Current `PRAGMA user_version` is **0**. Tables are created idempotently with `IF NOT EXISTS`; there is no versioned server-store migration runner.
- WAL, `synchronous=FULL`, foreign keys on, 5000 ms busy timeout. `BEGIN IMMEDIATE` transaction atomically reserves both user/global counts and attempt row immediately before upstream dispatch.
- Exactly **one Gateway process/instance/region**. No autoscaling, PM2 cluster, second worker, overlapping old/new application instances, replicas or preview service pointed at the same store. Local CLI/backup connections are allowed; they use SQLite locking. In-memory concurrency/rate controls would be multiplied by extra application processes even though quotas remain transactional.
- Restart/redeploy must reuse the same disk and path. Do not seed a new DB on each boot. Missing file creates a fresh empty store; this is acceptable only on the approved first bootstrap. Unexpected missing/empty DB later means **stop activation and recover**, not reissue tokens into reset counters.
- Corrupt/unreadable store disables readiness; no automatic repair/reset. Readiness is a table availability check, not a full integrity audit. Use `backup.cjs verify` before recovery/activation. Preserve failed DB plus WAL for diagnosis.
- P5-03A makes no DB schema change, so the P5-02 binary and P5-03A artifact are schema-compatible; reopen/redeploy preservation is tested. There is no older-to-newer migration to execute in this milestone. A future schema change must first add an explicit schema version/migration, back up the compatible DB, and test both upgrade and rollback. If the old binary cannot open the new schema, rollback means **previous artifact plus its compatible app-level DB backup**, not binary-only rollback.

Render disks survive restart/redeploy but are unavailable to build/pre-deploy/one-off jobs. Operate the DB in the **running instance's shell**, not an ephemeral shell. Disk services cannot scale out and lose zero-downtime deploys. Plan a short maintenance interruption. A platform disk snapshot is not the application backup strategy. [Disk behavior and database recovery warning](https://render.com/docs/disks).

## 4. Complete deployment configuration

Reviewable templates: [`deploy/gateway/.env.example`](../deploy/gateway/.env.example) and the Blueprint. The env example is not loaded automatically and ships **live authorization OFF**. The Blueprint marks both live authorization and the OpenAI key `sync: false`, so an approved operator must supply them; it contains no secret value. Do not put a key or issued token in Git, CLI arguments, artifact or Android.

| Class | Setting | Proposed operator value / requirement |
| --- | --- | --- |
| SECRET | `OPENAI_API_KEY` | Server secret, absent during this task. Missing key keeps readiness/AI closed |
| NON-SECRET | `NODE_VERSION`, `NODE_ENV`, `BETA_ENV`, `SKIP_INSTALL_DEPS` | `24.21.0`, `production`, `production`, `true` |
| NON-SECRET | `OPENAI_UPSTREAM_MODE` | `live` for eventual beta; explicit `mock` + `BETA_ENV=test` only for isolated synthetic rehearsal |
| NON-SECRET SAFETY GATE | `OPENAI_LIVE_AUTHORIZED` | `0` while locked; `1` only after separate approval for live service/inference |
| NON-SECRET | `BETA_AUTH_ENABLED` | `1` |
| NON-SECRET | `BETA_PERSISTENT_ROOT`, `BETA_STORE_PATH` | `/var/data`, `/var/data/just-speak/gateway.sqlite` |
| NON-SECRET | `BETA_BIND_HOST`, `PORT` | `0.0.0.0`; Render supplies `PORT` (normally 10000) |
| OPERATIONAL LIMIT | `BETA_DAILY_ASR_LIMIT`, `BETA_DAILY_LLM_LIMIT` | **20 / 40** per token per UTC day; generation and analysis share LLM bucket |
| OPERATIONAL LIMIT | `BETA_GLOBAL_DAILY_LIMIT` | **300** upstream attempts per UTC day across all testers; attempts, not a dollar guarantee |
| OPERATIONAL LIMIT | `BETA_REQUESTS_PER_MINUTE` | **12** per token, memory only |
| OPERATIONAL LIMIT | `BETA_PER_TOKEN_CONCURRENCY`, `BETA_GLOBAL_CONCURRENCY` | **1 / 3**, covers body upload through upstream completion |
| OPERATIONAL LIMIT | `BETA_MAX_AUDIO_BYTES`, `BETA_MAX_JSON_BYTES` | **4,194,304 / 65,536**; multipart envelope adds 16,384 bytes to HTTP body cap |
| OPERATIONAL LIMIT | `BETA_HEADER_TIMEOUT_MS`, `BETA_BODY_TIMEOUT_MS` | **10,000 / 30,000**; Node max header bytes 8192; keep-alive 1000 ms |
| OPERATIONAL LIMIT | `BETA_ASR_TIMEOUT_MS`, `BETA_LLM_TIMEOUT_MS` | **45,000 / 30,000**, cancellation covers upstream fetch/response |

There is no HTTP/admin provisioning secret. Tester bearer credentials are SECRET during delivery and remain revocable client credentials; only their SHA-256 hashes are stored server-side. Host account/SSH/private-repository credentials are outside application environment variables.

These are **proposed limits requiring operator acceptance**, not hidden live defaults. Live config omissions fail closed. Token overrides can lower user quotas. Retry attempts count separately. Daily windows reset at 00:00 UTC / 09:00 KST. A crash between reservation and dispatch may conservatively count an unsent attempt; no uncertain attempt is refunded.

Audio MIME allowlist is `audio/m4a`, `audio/mp4`, with MP4 `ftyp` validation. Current app uses AAC/M4A at 128,000 bit/s (Expo HIGH_QUALITY): 3 minutes ≈2.88 MB plus container overhead; 4 MiB provides headroom, not a guaranteed recording duration limit. Worst body+ASR budget is approximately 75 seconds, below the client's 90-second deadline. Proxy upload/response limits must accommodate this; the Gateway still enforces its own smaller caps.

## 5. HTTPS and Android URL

Future URL: **`https://<assigned-service-name>.onrender.com`**, no bought domain needed. Actual hostname is unknown until an approved service exists; no invented hostname is configured. Render terminates TLS at ingress and forwards internal HTTP to the bound port. Do not expose a second public Node port or add permissive CORS. Android is native and does not need CORS. [Web-service ingress](https://render.com/docs/web-services).

Set Render's normal health-check path to **`/readiness`** after activation. `/health` is acceptable only for the explicitly locked bootstrap/recovery phase, where readiness=503 and AI=503 are expected. Neither route exposes configuration values or calls OpenAI. Platform health checks can restart unhealthy processes. [Health behavior](https://render.com/docs/health-checks).

Android's single source is `src/config/gateway.ts` (`GATEWAY_BASE_URL`), used by provider creation and beta-code validation. Today it is explicitly the development endpoint `http://127.0.0.1:3000`; this does **not** qualify as a beta endpoint. In the later deployment task, replace it with the **exact assigned HTTPS origin** and rebuild the Release bundle. URL is public configuration, not a secret; no user endpoint editor or remote-config service is needed for 3–10 testers. Changing host later requires an APK update unless a stable domain is separately approved. Transport accepts HTTP only for the narrow local allowlist and rejects every public cleartext host; tests cover public-HTTP rejection, local-development acceptance and HTTPS acceptance.

Transport rejects non-loopback HTTP; Android base cleartext is false with narrow localhost/127.0.0.1/10.0.2.2 development exceptions. Keep these rules unchanged. Do not depend on HTTP redirects to protect bearer uploads. Final independent-phone acceptance must run on cellular/external Wi-Fi with no Metro, PC server or ADB reverse, and check HTTPS/no redirects, auth, upload cap, timeouts, restart, revocation and initial/recall loops. This task changes no Android source or APK.

## 6. Hosting comparison — current official research

Verified 2026-09-23, USD, before tax and OpenAI charges. Account availability, provider ingress behavior and actual resource usage still need deployment-time checks.

| Shape | Price / free limits | Persistence, HTTPS, upload/time fit | Effort / decision |
| --- | --- | --- | --- |
| **Render paid Node + disk (recommended)** | $7 compute + $0.25 × 1 GB = **$7.25/month**, Hobby workspace $0. Free compute cannot attach disk and sleeps after 15 minutes | Same mounted SQLite through deploy; managed service hostname/TLS; long-running HTTP supports stated 100-minute response window. Exact edge body-size limit not established here: verify 4 MiB multipart + envelope on MOCK before live | Low operational work; single instance with brief deploy downtime; 512 MB adequacy must be observed under configured 3-request load |
| Railway Hobby + one volume, Singapore | **$5 monthly minimum**, credited toward usage. RAM $10/GB-month, CPU $20/vCPU-month, volume $0.15/GB-month, egress $0.05/GB. Free: $1 resources/month, 0.5 GB volume; Hobby volume default 5 GB | Volume required; platform hostname/TLS; HTTP 15-minute total / 5-minute idle/upload window exceeds app budget. Enforce one replica and no service sleep | Good alternative, variable bill. Illustrative 0.25–0.5 GB RAM + 0.05 average vCPU + 1 GB used volume + 3 GB egress gives about **$5–$6.30/month**, not a measured promise |
| DigitalOcean Basic VM + local SQLite + reverse proxy | **$6/month** for 1 GiB RAM, 1 vCPU, 25 GiB SSD; optional weekly backups +20% = **$7.20**, domain/other costs extra. No permanent free VM assumed | Durable VM disk across process/redeploy; operator installs/configures HTTPS proxy, certificates, firewall and backups. Multipart/timeout configured by operator | More work: OS patching, process manager, firewall, TLS lifecycle, DNS/hostname. No advantage sufficient to justify it for first 3–10 testers |

Sources: [Render pricing](https://render.com/pricing), [Render free limitations](https://render.com/docs/free), [Render response window](https://render.com/docs/render-vs-vercel-comparison); [Railway pricing](https://docs.railway.com/pricing), [plans](https://docs.railway.com/pricing/plans), [volumes](https://docs.railway.com/volumes/reference), [network limits](https://docs.railway.com/networking/public-networking/specs-and-limits), [Singapore](https://docs.railway.com/deployments/regions); [DigitalOcean VM prices](https://www.digitalocean.com/pricing/droplets), [backup pricing](https://www.digitalocean.com/pricing).

Render Hobby includes **5 GB outbound/month**, then $0.15/GB; audio forwarded to OpenAI counts as outbound too. Illustrative 10 testers × 4 transcriptions/day × 2 MB × 30 days ≈2.4 GB plus responses; likely near base cost if other usage is small. At maximum 200 ASR/day × 4 MiB × 30 days, audio alone is ≈25.2 decimal GB, about **$3.03 extra egress** before other traffic. Recommend a **$12/month hosting planning budget** with billing review, not a hard spending guarantee. OpenAI usage budget is separate; no inference-price estimate was invented. [Bandwidth accounting](https://render.com/docs/outbound-bandwidth).

Ephemeral serverless/container filesystems are unsuitable without durable single-writer storage; no remote DB migration is justified for this beta. Do not use a developer tunnel.

## 7. Approval packet before resource creation

No approval requested or inferred in this preparation. The next operator must obtain explicit approval for this concrete package before clicking create/publishing:

1. Create one Render Web Service in **Singapore**, from the reviewed artifact-only private repository/commit.
2. Select paid `0.5c-512mb` compute, approximately **$7/month**, one instance only, manual deploys/no autoscaling.
3. Attach one **1 GB** disk at `/var/data`, approximately **$0.25/month**. Base fixed estimate: **$7.25/month**, excluding tax, bandwidth/overage and OpenAI.
4. Expose the provider-managed public HTTPS endpoint and accept Render's processing/logging boundary; no custom domain/DNS purchase.
5. Configure `OPENAI_API_KEY` only in Render secret environment and separately authorize live inference/cost. Host creation alone does not authorize paid inference.
6. Create/persist the operational SQLite DB on the mounted disk; accept the documented backup owner/retention, short deploy outage and one-instance design.
7. Provision one temporary tester token, build one Android APK with the exact HTTPS endpoint, and perform one controlled external-device initial/recall E2E. Token delivery and APK signing remain their own controlled boundaries.
8. B0-3 and B0-4 must pass before actual tester distribution/data upload. Preparation/deployment alone does not authorize a beta-ready declaration.

## 8. Deterministic deployment and rollback runbook (NOT executed)

### Prepare and locked first boot

1. Verify source checkpoint and preserve P1B changes. Run guarded typecheck/default tests and `npm run gateway:build`. Record artifact ID, `artifact.json`, source revision/hashes, dependency lock and prior good artifact. Export only manifest files; exclude any locally installed `node_modules` or runtime state.
2. After approval, publish the artifact-only tree to the approved private repo; record its exact commit. Review and sync its `render.yaml`: **manual deploys, one instance**, no previews/autoscaling, disk mount `/var/data`, Node 24.21.0, deterministic build command from section 1. Do not connect the mobile repository or a dirty working tree.
3. Host start command: `umask 077; exec node app/src/server/runGateway.js`. Inject nonsecret settings; keep `OPENAI_LIVE_AUTHORIZED=0` and key absent during locked bootstrap. Temporarily health-check `/health`. Expect `/health`=200, `/readiness`=503 and AI=503. This lets an operator inspect the actual running disk without enabling AI.
4. In that instance's shell, verify `/var/data` is mounted, ownership permits the service user, expected DB application ID/integrity, and correct path. Run `node check.cjs`; inspect actual Node version. Do not use pre-deploy/one-off jobs for DB/admin work. [Environment controls](https://render.com/docs/environment-variables), [running-instance SSH](https://render.com/docs/ssh).
5. Rehearse with **MOCK only**, no real key, synthetic tester/token, separate `/var/data/just-speak/mock.sqlite`, `BETA_ENV=test`, auth/limits explicit. Validate HTTPS 4 MiB multipart, oversize rejection, 75-second request budget, auth-before-body, quotas, restart/redeploy, backup recovery and logs at the real ingress. Revoke synthetic token and remove only its temporary plaintext. Never copy mock quotas/tokens into the live store.
6. Return to locked live configuration and the correct live DB; confirm safe health/readiness. A production key/activation is a separate approved step. After that approval, inject the key, authorize live, set health-check `/readiness`; `/readiness` alone makes no upstream call. No tester tokens are issued until store persistence and backup are verified.
7. Issue individual credentials from the running instance using `node app/scripts/betaToken.js create --label tester-01 --output-file .local-beta/secrets/tester-01.token`. Safely transfer/deliver without terminal/log output; delete the transient plaintext after delivery. CLI uses `BETA_STORE_PATH`; list/revoke use safe IDs. Never use `--stdout` in recorded automation.
8. In a later Android change, set the assigned HTTPS URL. Independent-phone acceptance plus signing/disclosure are required before inviting testers. Record deployment ID, artifact ID, nonsecret config, secret revision identifier (no value), DB path and backup receipt.

### Upgrade / rollback

1. Schedule a short quiet interval; no rolling/multi-instance deployment. Back up the DB first. The frozen server has only 5-second shutdown grace: in-flight calls can be cut off, and charged attempts must remain counted. Notify testers to stop AI actions before maintenance; local learning remains available.
2. For controlled maintenance, redeploy the same artifact with live authorization OFF and temporary `/health` checking; verify AI=503 before further operations. Keep a record of uncertain attempts. Then deploy the selected new artifact with the **same mounted disk/path** and locked authorization. Verify hashes/runtime, store integrity, revocations/counts and schema compatibility before activation.
3. If unhealthy, select the **previous artifact commit as a new manual deployment while keeping current locked configuration**. Reuse the same DB; never overwrite it merely to roll back code. Then validate and explicitly reactivate under the accepted authorization.
4. Avoid blind dashboard Rollback: it can restore older env values and health-check settings (including live authorization or old secret), while disks keep current data. Record and review the effective config if the provider rollback feature is used. Platform/runtime changes are not necessarily rolled back. [Render rollback semantics](https://render.com/docs/rollbacks).
5. If schema-incompatible/corrupt, remain locked and follow recovery below. No automatic fresh DB or token regeneration workaround. Keep at least the prior two approved artifact trees outside the host build cache.

## 9. Backup and recovery runbook (local algorithm tested)

Policy for this small beta: operator runs a **daily** SQLite backup and another before every deploy/token revocation batch; backs up again immediately after important revocations. Target RPO <=24 hours, operational RTO target <=1 hour (not a measured SLA). Keep 7 daily plus 2 pre-deploy copies after verifying storage capacity. No scheduler/cloud backup service was created.

Use the SQLite online backup API, not a raw copy of a running `.sqlite` file. It includes committed WAL content in a consistent snapshot. [SQLite backup mechanism](https://www.sqlite.org/backup.html).

In the running service shell (future, replace the timestamp):

```sh
umask 077
mkdir -p /var/data/just-speak/backups
node backup.cjs verify /var/data/just-speak/gateway.sqlite
node backup.cjs create /var/data/just-speak/gateway.sqlite /var/data/just-speak/backups/20260923T120000Z.sqlite
node backup.cjs verify /var/data/just-speak/backups/20260923T120000Z.sqlite
```

The backup tool refuses missing/unrelated/corrupt sources and existing output files; reports only status/SHA-256. A backup on the same disk is **not disaster protection**. Use host-authenticated SCP to export to the operator's access-controlled encrypted disk, verify SHA-256, and test reopening it with the same artifact/runtime. Use the SSH destination supplied by the actual host; never disable host-key checking or send DB bytes through task logs. No new paid object store is required for 3–10 testers. Host transfer remains untested until an approved host exists.

Recovery sequence:

1. Disable live authorization, use `/health` for the locked service, confirm readiness/AI closed. Preserve the original DB/WAL/SHM and record incident time, backup time and current UTC quota day.
2. Verify exported backup hash/integrity. Restore into a **new, uniquely named** persistent path (e.g. `/var/data/just-speak/recovered-20260923T130000Z.sqlite`), never overwrite an open source or copy stale sidecars alongside a standalone snapshot. `backup.cjs create BACKUP NEW_PATH` safely performs this copy using SQLite.
3. An old backup can resurrect revoked tokens and lower usage counters. **Before pointing live service at it, revoke every restored token** using its safe ID with `betaToken.js revoke --store NEW_PATH --id ID`. Enumerate through `list --store NEW_PATH`; this reveals no bearer/hash. These formerly issued codes must remain revoked permanently. Issue replacements only after verification, without resetting Android learning data.
4. Keep live authorization OFF **until the next UTC day after the last possible pre-recovery upstream attempt** (the incident/lock time, not the backup date). This deliberately sacrifices remaining daily availability rather than reopening stale cost headroom. Verify all restored records revoked. Preserve historical usage as recovered; document the unaccounted interval. If an earlier recovery is essential, a separately reviewed conservative counter-reconciliation procedure is required; do not manually zero counters.
5. Configure `BETA_STORE_PATH=NEW_PATH`, restart locked, verify integrity/status/counters and backup again. After the hold and approval, reissue individual tokens, activate and confirm readiness. Keep the failed store/old backup for diagnosis until operator retention approval. Do not delete user Android data.

## 10. Evidence and remaining gates

| Check | Result |
| --- | --- |
| Required HEAD/tag/branch, benchmark diff | Exact checkpoint; benchmark diff empty; three unrelated P1B review JSON edits preserved |
| Repeat artifact build | Identical content-addressed artifact, 28 files; server-only allowlist enforced |
| Runtime dependency install | `npm ci --omit=dev --ignore-scripts --offline --no-audit --no-fund`: two packages from local cache; no registry request |
| Local compiled process | MOCK generation succeeds; process restart preserves quota/revocation; missing live safety/secret remains closed |
| Backup/restore | Open WAL snapshot, token/revocation/user/global counts survive; missing/corrupt/unrelated source and overwrite refusal tested |
| TypeScript / full regression | `npx --offline tsc --noEmit` PASS; focused deployment **5 PASS**; full **43 suites, 521 PASS, 2 online-only SKIPPED** |
| Linux host / Node 24.21.0 | **NOT YET PROVEN**. Local Node 24.15.0 only. Native binary exists for Linux in pinned dependency, but loading on target must be checked |
| Provider public ingress / volume redeploy / transfer | **NOT YET PROVEN**; official capabilities researched, no resource created |
| Android external HTTPS | **NOT YET PROVEN**; URL remains loopback, no APK rebuild |
| External AI / costs | OpenAI calls 0; paid OpenAI $0; cloud resources/purchases/public deployments 0. Official hosting web research performed |

The final content-addressed artifact ID is generated **after the freeze commit** so its manifest records the frozen commit; it is recorded in the freeze report rather than hard-coded into this source document. Its production-only offline install and `node check.cjs` must pass with an isolated local dependency copy. Issued-token/OpenAI-key patterns in artifact payload must be **NOT_FOUND**. No live key or root `.env` is read; the credential-stripping preload is used for builds/tests. Default tests enforce local-only fetch; compiled MOCK process forbids any upstream fetch.

All preserved benchmark/P1B file fingerprints must match the pre-existing preservation inventory and `git diff artifacts/benchmark` remain empty. Android, token CLI and root dependency lock are unchanged. P5-03A changes only deployment configuration validation/log evidence in the frozen server boundary; authentication, quota, concurrency and provider semantics are unchanged. The generated artifact is ignored under `dist/`; no runtime database or issued-token plaintext is included.

Next: approve the specific hosting/operating packet, then a separate **P5-MVP-03B-BETA-GATEWAY-DEPLOY** task with explicit deployment and inference boundaries. No B0 resolved by this preparation: **B0-1 Independent HTTPS Gateway; B0-3 Sustainable beta signing; B0-4 Pre-AI data-processing disclosure**.
