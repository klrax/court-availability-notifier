# Deployment & Configuration

## Environment Variables ([`.env.example`](../../.env.example))

| Variable | Purpose | Default |
| :--- | :--- | :--- |
| `SENDGRID_API_KEY` | SendGrid API key (preferred) | — |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Gmail SMTP fallback credentials | — |
| `FROM_EMAIL`, `NOTIFICATION_EMAILS` | Sender and comma-separated recipients | — |
| `WS_SCS_TIME_PERIOD` | `today`, `tomorrow`, `thisweek`, or `thismonth` | `thisweek` |
| `WS_SCS_LOCATION` / `WS_SCS_PURPOSE` | Facility and activity codes | `4000_70300` / `2000_2000040` |
| `WS_SCS_COURTS` | Comma-separated `#facility-select` court IDs | `70300070..70300100` |
| `NOTIFICATION_DEDUPE_MINUTES` | Deduplication lookback window in minutes | `360` |
| `PORT` | HTTP server port | `8080` |

## Container & Cloud Run

- [`Dockerfile`](../../Dockerfile) packages Node.js, Playwright browsers, and compiled TypeScript for **Google Cloud Run**.
- **Cloud Scheduler** triggers the check endpoint on a fixed schedule.
- See [`README.md`](../../README.md) and [`NOTES.md`](../../NOTES.md) for deployment commands and operational gotchas.

---

[← Architecture & Pipeline](./architecture.md) | [Wiki Home](./README.md)
