# Architecture & Pipeline

## Module Map

| File | Responsibility |
| :--- | :--- |
| [`src/index.ts`](../../src/index.ts) | Express server exposing health and availability-check HTTP endpoints |
| [`src/checker.ts`](../../src/checker.ts) | Headless Playwright runner navigating WS-SCS search forms and parsing open slots |
| [`src/notificationLog.ts`](../../src/notificationLog.ts) | Cloud Logging-backed deduplication suppressing repeat slot alerts within `NOTIFICATION_DEDUPE_MINUTES` |
| [`src/email.ts`](../../src/email.ts) | Email dispatcher using SendGrid (`SENDGRID_API_KEY`) or Gmail SMTP via Nodemailer (`GMAIL_USER` / `GMAIL_APP_PASSWORD`) |
| [`src/types.ts`](../../src/types.ts) | Shared TypeScript interfaces for slots, availability results, and config |

## Deduplication Flow

1. `checker.ts` polls each court in `WS_SCS_COURTS` (Courts A–D: `70300070`–`70300100`).
2. Open slots are converted to unique `(court, date, time)` slot keys.
3. `notificationLog.ts` queries Cloud Logging for recently notified keys within the dedupe window (default `360` minutes) and only forwards new slots to `email.ts`.

---

[Wiki Home](./README.md) | [Deployment & Configuration →](./deployment.md)
