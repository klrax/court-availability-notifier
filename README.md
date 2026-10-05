# Availability Notifier

A Cloud Run service that checks website availability using Playwright and sends email notifications via SendGrid.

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
- `SENDGRID_API_KEY` - Your SendGrid API key
- `FROM_EMAIL` - Sender email address (must be verified in SendGrid)
- `NOTIFICATION_EMAILS` - Comma-separated list of recipient emails
- `NOTIFICATION_DEDUPE_MINUTES` - Optional window for suppressing repeated notifications for the same slot. Defaults to 60.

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
  --region us-central1 \
  --memory 1Gi \
  --timeout 60s \
  --set-env-vars "SENDGRID_API_KEY=your-key,FROM_EMAIL=noreply@yourdomain.com,NOTIFICATION_EMAILS=user@example.com"
```

### 3. Set up Cloud Scheduler for 5-minute intervals

```bash
# Get the service URL
SERVICE_URL=$(gcloud run services describe availability-notifier --platform managed --region us-central1 --format 'value(status.url)')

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
│   ├── checker.ts    # Site checking logic with Playwright
│   ├── email.ts      # SendGrid email notifications
│   └── types.ts      # TypeScript interfaces
├── Dockerfile        # Container configuration with Playwright
├── playwright.config.ts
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
