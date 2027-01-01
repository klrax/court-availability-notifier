# Overview

<details>
<summary>Relevant source files</summary>

The following files were used as context for generating this wiki page:

- [NOTES.md](../../NOTES.md)
- [README.md](../../README.md)

</details>



The Court Availability Notifier service is a TypeScript application designed to monitor the Minato City Facility Reservation System (`港区施設予約`, WS-SCS) for open tennis courts (`テニスコートＡ〜Ｄ` at `芝浦中央公園運動場`) using Playwright browser automation [`README.md:1-3`](../../README.md#L1-L3), [`NOTES.md:22-25`](../../NOTES.md#L22-L25). When open slots are detected, the service filters out recently reported slots using Cloud Logging [`README.md:31`](../../README.md#L31), [`NOTES.md:16`](../../NOTES.md#L16) and dispatches email notifications via Gmail or SendGrid [`README.md:3`](../../README.md#L3), [`NOTES.md:17`](../../NOTES.md#L17).

The service is packaged as a containerized application [`README.md:52-64`](../../README.md#L52-L64) intended for deployment on Google Cloud Run [`README.md:1-3`](../../README.md#L1-L3), [`NOTES.md:5-10`](../../NOTES.md#L5-L10) where it is typically invoked at regular intervals by Cloud Scheduler [`README.md:80-92`](../../README.md#L80-L92), [`NOTES.md:7-10`](../../NOTES.md#L7-L10).

### High-Level Architecture & Component Mapping

The following diagram illustrates the relationship between external triggers, HTTP routing, site scraping, deduplication logic, and email dispatch, mapping natural language concepts to concrete code entities in the repository.

```mermaid
graph TD
    Scheduler["Cloud Scheduler Job"] -->|HTTP GET /check| Server["Express HTTP Server (src/index.ts)"]
    Server -->|Runs checkAllSites| Checker["Availability Checker (src/checker.ts)"]
    Checker -->|Automates Chromium| WSCS["Minato City WS-SCS Booking Portal"]
    Checker -->|Extracts & Verifies Slots| Dedupe["Notification Deduplicator (src/notificationLog.ts)"]
    Dedupe -->|Queries/Writes Logs| GCL["Google Cloud Logging API"]
    Checker -->|New Slots Found| Emailer["Email Dispatcher (src/email.ts)"]
    Emailer -->|SMTP / HTTP API| Provider["Gmail or SendGrid"]
```
*Sources: [`README.md:94-108`](../../README.md#L94-L108), [`NOTES.md:12-18`](../../NOTES.md#L12-L18)*

### Execution Pipeline Overview

The runtime workflow bridges external invocation triggers with core domain execution modules. 

```mermaid
graph LR
    subgraph "Triggers"
        T1["HTTP Client / Cloud Scheduler"]
    end
    subgraph "Entrypoints"
        E1["src/index.ts (GET /check)"]
    end
    subgraph "Core Pipeline"
        P1["src/checker.ts (checkAllSites)"]
        P2["src/notificationLog.ts (isRecentlyReported)"]
        P3["src/email.ts (sendNotificationEmail)"]
    end
    T1 -->|Requests| E1
    E1 -->|Executes| P1
    P1 -->|Filters Slots| P2
    P1 -->|Dispatches Alerts| P3
```
*Sources: [`README.md:97-102`](../../README.md#L97-L102), [`NOTES.md:12-18`](../../NOTES.md#L12-L18)*

### Child Pages and Detailed References

This documentation is split into specialized child pages covering setup, interfaces, and operational procedures:

- **[Getting Started & Configuration](./1.1-getting-started-and-configuration.md)** — Covers local development prerequisites, npm scripts, environment configuration via `.env.example`, and project-level TypeScript and Playwright settings.
- **[HTTP API & Entrypoints](./1.2-http-api-and-entrypoints.md)** — Documents the Express HTTP server implementation (`src/index.ts`), HTTP endpoints (`GET /`, `GET /check`, `GET /test-email`), error handling protocols, and command-line execution (`npm run check`).

*Sources: [`README.md:5-48`](../../README.md#L5-L48), [`NOTES.md:12-15`](../../NOTES.md#L12-L15)

---

[Wiki Home](./README.md) | [1.1 Getting Started & Configuration →](./1.1-getting-started-and-configuration.md)
