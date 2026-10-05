# Availability Notifier

A Cloud Run service that checks the Minato-ku facility booking site (港区施設予約) for open tennis courts (テニスコートＡ〜Ｄ at 芝浦中央公園運動場) using Playwright and sends email notifications via Gmail or SendGrid. Each open slot (court + date + time) is alerted at most once per dedupe window (default 6 hours).

## Setup

### 1. Install dependencies

```bash
npm install
npx playwright install chromium
```

### 2. Configure environment variables

Copy `.env.example` to `.env` and fill in your values:

```bash
cp .env.example .env
```

Required variables:
- `GMAIL_USER` + `GMAIL_APP_PASSWORD` (or `SENDGRID_API_KEY`) - Email provider credentials
- `FROM_EMAIL` - Sender email address
- `NOTIFICATION_EMAILS` - Comma-separated list of recipient emails

Optional variables:
- `WS_SCS_COURTS` - Courts to check (default: all four, `70300070,70300080,70300090,70300100`)
- `NOTIFICATION_DEDUPE_MINUTES` - Window for suppressing repeated notifications for the same slot (court + date + time). Defaults to 360 (6 hours).

When availability is found, the service writes a structured Cloud Logging entry after a notification is sent. Future checks query those logs and suppress slots that were already reported within the dedupe window.

### 3. Customize site checkers

Edit `src/checker.ts` to customize the availability check logic for each site. The `checkAvailability` function should return `true` when slots/tickets are available.

## Local Development

```bash
# Run the checker directly
npm run check

# Start the server
npm run dev

# Trigger a check via HTTP
curl http://localhost:8080/check
```

## Deploy to Cloud Run

### 1. Build and push the container

```bash
# Set your project ID
export PROJECT_ID=your-gcp-project-id

# Build the image
gcloud builds submit --tag gcr.io/$PROJECT_ID/availability-notifier

# Or use Docker directly
docker build -t gcr.io/$PROJECT_ID/availability-notifier .
docker push gcr.io/$PROJECT_ID/availability-notifier
```

### 2. Deploy to Cloud Run

```bash
gcloud run deploy availability-notifier \
  --image gcr.io/$PROJECT_ID/availability-notifier \
  --platform managed \
  --region asia-northeast1 \
  --memory 1Gi \
  --timeout 120s \
  --set-env-vars "GMAIL_USER=you@gmail.com,GMAIL_APP_PASSWORD=your-app-password,NOTIFICATION_EMAILS=user@example.com,NOTIFICATION_DEDUPE_MINUTES=360"
```

To redeploy an existing service without touching its other settings, use `--update-env-vars` instead — `--set-env-vars` replaces all environment variables.

### 3. Set up Cloud Scheduler for 5-minute intervals

```bash
# Get the service URL
SERVICE_URL=$(gcloud run services describe availability-notifier --platform managed --region asia-northeast1 --format 'value(status.url)')

# Create a scheduler job
gcloud scheduler jobs create http availability-check \
  --schedule "*/5 * * * *" \
  --uri "$SERVICE_URL/check" \
  --http-method GET \
  --oidc-service-account-email your-service-account@your-project.iam.gserviceaccount.com
```

## Project Structure

```
├── src/
│   ├── index.ts      # Express server entry point
│   ├── checker.ts    # Site checking logic with Playwright (loops over courts A–D)
│   ├── notificationLog.ts # Per-slot alert dedupe via Cloud Logging
│   ├── email.ts      # Gmail / SendGrid email notifications
│   └── types.ts      # TypeScript interfaces
├── Dockerfile        # Container configuration with Playwright
├── playwright.config.ts
├── NOTES.md          # Repo structure notes and change log
├── package.json
└── tsconfig.json
```

## Adding New Sites

Add a new entry to the `SITES` array in `src/checker.ts`:

```typescript
{
  name: 'My Site',
  url: 'https://example.com',
  checkAvailability: async (page: Page): Promise<boolean> => {
    await page.waitForLoadState('networkidle');
    // Your custom logic here
    const available = await page.locator('.available').count() > 0;
    return available;
  },
}
```
