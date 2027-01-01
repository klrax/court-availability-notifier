# Core Architecture

<details>
<summary>Relevant source files</summary>

The following files were used as context for generating this wiki page:

- [src/checker.ts](../../src/checker.ts)
- [src/email.ts](../../src/email.ts)
- [src/notificationLog.ts](../../src/notificationLog.ts)
- [src/types.ts](../../src/types.ts)

</details>



This page outlines the end-to-end operational pipeline of the Court Availability Notifier service. It details the journey from browser automation and slot parsing through duplicate suppression to email dispatch, powered by shared TypeScript data contracts. 

For deep technical dives into individual subsystems, refer to the child pages:
- [Availability Checker & Data Models](./2.1-availability-checker-and-data-models.md)
- [Notification Deduplication & Logging](./2.2-notification-deduplication-and-logging.md)
- [Email Dispatch Subsystem](./2.3-email-dispatch-subsystem.md)

---

## End-to-End Pipeline Overview

The execution flow begins when a check is triggered (either via an HTTP endpoint or CLI command). The service instantiates a headless Chromium browser instance via Playwright to navigate the Minato City Facility Reservation System (WS-SCS), extracts calendar grid states, evaluates notification eligibility using a deduplication lookback window, and dispatches alerts via SendGrid or Gmail if fresh slots are detected.

```mermaid
graph TD
    subgraph "Entrypoint Space"
        CLI["CLI / HTTP Request"] --> RunCheck["checkAllSites() [src/checker.ts:163]"]
    end

    subgraph "Scraping Space"
        RunCheck --> Launch["chromium.launch() [src/checker.ts:168]"]
        Launch --> CheckSite["checkSite() [src/checker.ts:106]"]
        CheckSite --> Extract["extractSlots() [src/checker.ts:61]"]
    end

    subgraph "Deduplication Space"
        Extract --> Dedupe["getNotificationDedupeResult() [src/notificationLog.ts:38]"]
        Dedupe --> CheckCache{"shouldNotify?"}
        CheckCache -- "No" --> LogSkip["logSkippedDuplicateNotification() [src/notificationLog.ts:90]"]
        CheckCache -- "Yes" --> LogNotify["logAvailabilityNotification() [src/notificationLog.ts:68]"]
    end

    subgraph "Notification Space"
        LogNotify --> Send["sendNotification() [src/email.ts:37]"]
    end

    Sources: src/checker.ts:106-189, src/notificationLog.ts:38-107, src/email.ts:37-42
```

Sources: `src/checker.ts:106-189`, `src/notificationLog.ts:38-107`, `src/email.ts:37-42`

---

## Shared TypeScript Data Contracts

All core data structures governing site configurations, availability slot parsing, check results, and time periods are centralized in `src/types.ts`. These interfaces guarantee type safety across the scraping, logging, and notification subsystems.

| Interface / Type | File Location | Key Properties / Values | Role in Pipeline |
| :--- | :--- | :--- | :--- |
| `TimePeriod` | [`src/types.ts:3`](../../src/types.ts#L3) | `'today' \| 'tomorrow' \| 'thisweek' \| 'thismonth'` | Defines the search range parameter submitted to the WS-SCS form. |
| `AvailableSlot` | [`src/types.ts:16-20`](../../src/types.ts#L16-L20) | `date`, `time`, `facility` | Represents a single open booking slot extracted from the calendar DOM. |
| `SiteCheckResult` | [`src/types.ts:5-8`](../../src/types.ts#L5-L8) | `available: boolean`, `slots?: AvailableSlot[]` | Captures the output of an individual target site's scraping routine. |
| `SiteConfig` | [`src/types.ts:10-14`](../../src/types.ts#L10-L14) | `name`, `url`, `checkAvailability()` | Defines target site metadata and its execution handler. |
| `CheckResult` | [`src/types.ts:22-30`](../../src/types.ts#L22-L30) | `site`, `url`, `available`, `availableSlots`, `error` | Aggregated result structure returned by `checkAllSites()`. |

Sources: `src/types.ts:1-31`

---

## Subsystem Architecture & Child Pages

The core pipeline is partitioned into three distinct modular layers. Each layer encapsulates specific responsibilities, error recovery mechanisms, and external API interactions.

### 1. Availability Checker & Data Models
- **File:** [`src/checker.ts`](../../src/checker.ts) and [`src/types.ts`](../../src/types.ts)
- **Overview:** Manages headless Chromium automation via Playwright. It submits form criteria to the WS-SCS reservation system, handles AJAX court switching through `#facility-select`, and scrapes DOM elements inside `#week-info` to identify open calendar slots.
- **For details, see:** [Availability Checker & Data Models](./2.1-availability-checker-and-data-models.md)

Sources: `src/checker.ts:1-189`, `src/types.ts:1-31`

### 2. Notification Deduplication & Logging
- **File:** [`src/notificationLog.ts`](../../src/notificationLog.ts)
- **Overview:** Prevents notification spam by generating normalized slot keys (`site|date|time|facility`) and enforcing alert cooldown periods. It checks local in-memory caches and queries the Google Cloud Logging REST API using metadata service credentials to verify if a slot was recently reported.
- **For details, see:** [Notification Deduplication & Logging](./2.2-notification-deduplication-and-logging.md)

Sources: `src/notificationLog.ts:1-227`

### 3. Email Dispatch Subsystem
- **File:** [`src/email.ts`](../../src/email.ts)
- **Overview:** Implements provider resolution logic to switch dynamically between SendGrid (`@sendgrid/mail`) and Gmail (`nodemailer`), based on available environment credentials. It formats structured HTML tables and plain-text lists of available slots and manages transmission error propagation.
- **For details, see:** [Email Dispatch Subsystem](./2.3-email-dispatch-subsystem.md)

Sources: `src/email.ts:1-140`

---

[← 1.2 HTTP API & Entrypoints](./1.2-http-api-and-entrypoints.md) | [Wiki Home](./README.md) | [2.1 Availability Checker & Data Models →](./2.1-availability-checker-and-data-models.md)
