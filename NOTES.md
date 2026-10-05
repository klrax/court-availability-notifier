# Notes

## Repository structure

A small TypeScript service that runs on Google Cloud Run
(project `availability-notifier-project`, service `availability-notifier`,
region `asia-northeast1`). Cloud Scheduler job `availability-check` calls
`GET /check` every 5 minutes from 07:00 to 01:59 Tokyo time
(`*/5 0-1,7-23 * * *`, Asia/Tokyo). The schedule lives in Cloud Scheduler,
not in this repo.

| File | Role |
|---|---|
| `src/index.ts` | Express server. `GET /` health check, `GET /check` runs a check, `GET /test-email` sends a sample email. |
| `src/checker.ts` | Playwright logic. `SITES` lists sites to check; each has a `checkAvailability(page)` returning a boolean or `{ available, slots }`. `checkAllSites()` launches headless Chromium, runs every site, and emails new slots. Runnable directly via `npm run check`. |
| `src/notificationLog.ts` | Per-slot alert dedupe. After an email is sent it logs a structured `availability_notification_sent` entry with the slot keys; each check queries Cloud Logging (via the metadata-server token) for keys sent within `NOTIFICATION_DEDUPE_MINUTES` and skips them. Also keeps an in-memory copy, which is all that is used when running locally. |
| `src/email.ts` | Builds the HTML/text email and sends it via SendGrid (if `SENDGRID_API_KEY` set) or Gmail (`GMAIL_USER` + `GMAIL_APP_PASSWORD`). With neither, it only logs. |
| `src/types.ts` | Shared interfaces (`SiteConfig`, `AvailableSlot`, `CheckResult`, ...). |
| `Dockerfile` | Based on the Playwright 1.40 image, but `npx playwright install chromium` installs the browser matching the locked Playwright (1.57) — without it the browser launch fails. Builds with `tsc` and runs `dist/index.js`. |
| `.env.example` | All supported environment variables with defaults. |

### How the booking site check works (港区施設予約, https://web101.rsv.ws-scs.jp/web/)

1. On the search page, select the period radio (`thisweek` by default), the
   facility `#bname` (`4000_70300` = 芝浦中央公園運動場) and the purpose
   `#purpose` (`2000_2000040` = テニス), then click `#btn-go`.
2. The results page (`rsvWOpeInstSrchVacantAction.do`) shows a weekly
   calendar for **one court at a time**, Court A by default. The court is
   switched with the `#facility-select` dropdown, which reloads the calendar via
   AJAX (the URL does not change). Court codes:
   - `70300070` テニスコートＡ
   - `70300080` テニスコートＢ
   - `70300090` テニスコートＣ
   - `70300100` テニスコートＤ
3. Calendar cells have ids `YYYYMMDD_TimeCode` (e.g. `20261009_50`). Open
   cells contain `calendar_available_outline` (空き) or
   `calendar_few-available_outline` (一部空き) icons. Time codes:
   `10` 8–10, `20` 10–12, `30` 12–13, `40` 13–15, `50` 15–17, `60` 17–19, `70` 19–21.
4. The calendar's `#week-info caption` holds the court name, e.g.
   `芝浦中央公園運動場 テニスコートＢ`.

### Gotchas

- Cloud Run is stateless and may scale to zero between checks, so alert
  history has to live outside the process — it is read back from Cloud Logging.
- The legend on the results page uses the same availability icons as the
  calendar, so selectors must be scoped to `#week-info`.
- Redeploy with `--update-env-vars`, never `--set-env-vars` (which wipes the
  Gmail credentials and recipients set on the service).
- Locally on Apple Silicon, the Chromium bundled with Playwright 1.40 may fail
  to launch (`spawn Unknown system error -88`, bad CPU type). The Docker image
  is unaffected. For local testing, launching with `channel: 'chrome'` uses the
  installed Google Chrome instead.

## Change log

### 2026-10-05 — Check all four courts, 6-hour per-slot alert cooldown

**Problem**
- Only テニスコートＡ was checked: the results page defaults to Court A and the
  checker never switched courts. (At the time, Court B had open slots that
  were not being reported.)
- There was no alert de-duplication at all: every 5-minute check that found
  any open slot emailed all open slots again.

**Discovered**
- The deployed service (May 2, 2026) was built from commit `bc02c26`
  "Deduplicate availability notification emails" on branch
  `v1-2026/01/17-switch-to-gmail`, which was never merged into `main`. It
  added Cloud Logging–based dedupe (`NOTIFICATION_DEDUPE_MINUTES=60` on the
  service — the "1 hour" behavior), `#week-info`-scoped selectors, and the
  Dockerfile Chromium install. `main` without it would fail to launch a browser.

**Changes** (branch `courts-a-d-6h-cooldown`)
- Merged `bc02c26` so `main` matches what is deployed.
- `src/checker.ts`: after the search, loop over `WS_SCS_CONFIG.courts`
  (env `WS_SCS_COURTS`, default all four courts), switch `#facility-select`,
  wait for the caption to show that court, and collect its slots. A failure on
  one court is logged and the others are still checked; if every court fails
  the site check reports an error. Slot extraction moved into
  `extractSlots()`; the time-code map is now a module constant.
- Dedupe keys already include the facility (court) name, so each court's
  slots are tracked separately with no change to `notificationLog.ts` beyond
  the default window: `DEFAULT_DEDUPE_MINUTES` 60 → 360.
- `.env.example` / README: documented `WS_SCS_COURTS` and the 6-hour default,
  region corrected to `asia-northeast1`, suggested timeout raised to 120s since
  four courts are now checked per run.
- Check interval unchanged.
- Considered and dropped: a GCS-bucket alert history (`alertHistory.ts`),
  since the deployed Cloud Logging approach already works and needs no new
  infrastructure.

**Deploy steps required**
1. Redeploy from the repo root:
   `gcloud run deploy availability-notifier --source . --region asia-northeast1 --timeout 120s --update-env-vars NOTIFICATION_DEDUPE_MINUTES=360`
   (the service's env var overrides the code default, so it must be changed
   from 60).

**Verified**
- `npm run build` passes.
- Ran `checkAllSites()` twice in one process against the live site with the
  email sender stubbed to succeed: run 1 found 2 open Court B slots and
  "sent" them; run 2 skipped them as recently reported. A full 4-court check
  took about 12 seconds locally.
- Production logs (last 30 days) show `availability_notification_skipped_recently_reported`
  events and no Cloud Logging query failures, so the log-based dedupe works
  with the service's current permissions.
