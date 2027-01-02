# court-availability-notifier — Documentation

Cloud Run service that checks the Minato City Facility Reservation System (WS-SCS / 港区施設予約) for open tennis courts using Playwright and sends email alerts.

## Pipeline Overview

```mermaid
graph LR
    Scheduler["Cloud Scheduler / HTTP"] --> Server["src/index.ts<br/>Express Server"]
    Server --> Checker["src/checker.ts<br/>Playwright Scraper"]
    Checker --> Dedupe["src/notificationLog.ts<br/>Cloud Logging Dedupe"]
    Dedupe --> Email["src/email.ts<br/>SendGrid / Nodemailer"]
```

## Quick Start

```bash
cp .env.example .env   # Configure SendGrid or Gmail + WS_SCS_* settings
npm install
npm run dev            # Local Express server (default port 8080)
npm run build          # Compile TypeScript
```

## Pages

- [Architecture & Pipeline](./architecture.md) — HTTP entrypoints, Playwright scraping, deduplication, and email dispatch
- [Deployment & Configuration](./deployment.md) — Environment variables, Docker build, Cloud Run, and operational notes
