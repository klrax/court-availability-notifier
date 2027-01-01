# Deployment & Operations

<details>
<summary>Relevant source files</summary>

The following files were used as context for generating this wiki page:

- [Dockerfile](../../Dockerfile)
- [NOTES.md](../../NOTES.md)
- [README.md](../../README.md)

</details>



This page provides an overview of how the Court Availability Notifier service is containerized, deployed, and operated in production on Google Cloud Run, orchestrated via Google Cloud Scheduler. Because the service relies on headless browser automation (Playwright) and stateless cloud infrastructure, its deployment pipeline and runtime environment require specific configurations.

For detailed instructions and low-level specifications, refer to the child pages:
- [Containerization & Build Pipeline](./3.1-containerization-and-build-pipeline.md)
- [Cloud Run, Scheduler & Operational Gotchas](./3.2-cloud-run-scheduler-and-operational-gotchas.md)

---

## Deployment & Operational Architecture

The operational topology centers around a scheduled HTTP trigger hitting the Express entrypoint hosted on Google Cloud Run, which invokes the Playwright checker and uses Cloud Logging for distributed state management.

### Diagram: Operational & Runtime Architecture
```mermaid
graph TD
    CS["CloudSchedulerJob"] -->|"/check via OIDC"| CR["CloudRunService"]
    subgraph CloudRunContainer ["Cloud Run Container"]
        CR -->|HTTP GET| IDX["src/index.ts"]
        IDX -->|Executes| CHK["src/checker.ts"]
        CHK -->|Reads/Writes| LOG["src/notificationLog.ts"]
    end
    LOG -->|REST API Metadata Token| GCL["GoogleCloudLogging"]
    CHK -->|Playwright Headless Chromium| WS["WSSCSFacilitySite"]

    classDef default fill:#fff,stroke:#333,stroke-width:2px;
```
*Sources:* `README.md:66-92`, `NOTES.md:6-16`, `src/index.ts`, `src/checker.ts`, `src/notificationLog.ts`

---

## Containerization & Build Pipeline

The service packaging relies on a multi-layered Docker container built on top of an official Playwright base image. This ensures that system-level shared libraries and matching Chromium binaries are pre-provisioned alongside Node.js and TypeScript compiler tools (`tsc`), preventing runtime browser launch failures in production environments.

For deeper technical details regarding base image selection (`mcr.microsoft.com/playwright:v1.40.0-jammy`), Chromium binary matching (`npx playwright install chromium`), layer caching strategies, and TypeScript build commands, see the child page: [Containerization & Build Pipeline](./3.1-containerization-and-build-pipeline.md).

*Sources:* `Dockerfile:1-20`, `README.md:52-64`, `NOTES.md:19`

---

## Cloud Run, Scheduler & Operational Gotchas

Production deployment targets Google Cloud Run in the `asia-northeast1` region with an extended request timeout to accommodate multi-court sequential scraping [`README.md:68-76`]. Periodic execution is managed by a Google Cloud Scheduler cron job invoking the `GET /check` endpoint using OIDC authentication [`README.md:87-92`, `NOTES.md:7-10`]. Operating this serverless workflow requires specific precautions—such as using `--update-env-vars` instead of `--set-env-vars` to prevent wiping credentials, and handling local Apple Silicon hardware constraints [`README.md:78`, `NOTES.md:42-53`].

For comprehensive `gcloud` command-line deployment guides, scheduler configuration templates, environment variable caveats, and local developer troubleshooting, see the child page: [Cloud Run, Scheduler & Operational Gotchas](./3.2-cloud-run-scheduler-and-operational-gotchas.md).

*Sources:* `README.md:50-92`, `NOTES.md:6-10, 42-53`

---

[← 2.3 Email Dispatch Subsystem](./2.3-email-dispatch-subsystem.md) | [Wiki Home](./README.md) | [3.1 Containerization & Build Pipeline →](./3.1-containerization-and-build-pipeline.md)
