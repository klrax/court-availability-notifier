import { AvailableSlot } from './types';

const SENT_EVENT = 'availability_notification_sent';
const SKIPPED_EVENT = 'availability_notification_skipped_recently_reported';
const DEFAULT_DEDUPE_MINUTES = 360;
const LOG_QUERY_TIMEOUT_MS = 5000;
const METADATA_ROOT = 'http://metadata.google.internal/computeMetadata/v1';

interface SlotEntry {
  key: string;
  slot?: AvailableSlot;
}

interface LoggingEntry {
  jsonPayload?: {
    event?: string;
    siteName?: string;
    slotKeys?: string[];
  };
}

interface EntriesListResponse {
  entries?: LoggingEntry[];
  nextPageToken?: string;
}

export interface NotificationDedupeResult {
  shouldNotify: boolean;
  slotsToNotify?: AvailableSlot[];
  candidateSlotKeys: string[];
  skippedSlotKeys: string[];
  recentlyReportedSlotKeys: string[];
  lookbackMinutes: number;
}

const inMemoryReportedSlotKeys = new Map<string, number>();

export async function getNotificationDedupeResult(
  siteName: string,
  availableSlots?: AvailableSlot[]
): Promise<NotificationDedupeResult> {
  const lookbackMinutes = getDedupeLookbackMinutes();
  const entries = buildSlotEntries(siteName, availableSlots);
  const candidateSlotKeys = entries.map((entry) => entry.key);
  const recentlyReportedSlotKeys = await findRecentlyReportedSlotKeys(
    siteName,
    candidateSlotKeys,
    lookbackMinutes
  );
  const recentlyReportedSet = new Set(recentlyReportedSlotKeys);
  const freshEntries = entries.filter((entry) => !recentlyReportedSet.has(entry.key));
  const skippedSlotKeys = entries
    .filter((entry) => recentlyReportedSet.has(entry.key))
    .map((entry) => entry.key);

  return {
    shouldNotify: freshEntries.length > 0,
    slotsToNotify: availableSlots && availableSlots.length > 0
      ? freshEntries.flatMap((entry) => entry.slot ? [entry.slot] : [])
      : availableSlots,
    candidateSlotKeys,
    skippedSlotKeys,
    recentlyReportedSlotKeys,
    lookbackMinutes,
  };
}

export function logAvailabilityNotification(
  siteName: string,
  siteUrl: string,
  details: string | undefined,
  availableSlots: AvailableSlot[] | undefined,
  slotKeys: string[]
): void {
  rememberReportedSlotKeys(slotKeys);

  console.log(JSON.stringify({
    severity: 'INFO',
    event: SENT_EVENT,
    message: 'Availability notification sent',
    siteName,
    siteUrl,
    details,
    slotKeys,
    availableSlots: availableSlots || [],
    notifiedAt: new Date().toISOString(),
  }));
}

export function logSkippedDuplicateNotification(
  siteName: string,
  siteUrl: string,
  dedupeResult: NotificationDedupeResult
): void {
  console.log(JSON.stringify({
    severity: 'INFO',
    event: SKIPPED_EVENT,
    message: 'Availability notification skipped because all slots were reported recently',
    siteName,
    siteUrl,
    candidateSlotKeys: dedupeResult.candidateSlotKeys,
    skippedSlotKeys: dedupeResult.skippedSlotKeys,
    recentlyReportedSlotKeys: dedupeResult.recentlyReportedSlotKeys,
    lookbackMinutes: dedupeResult.lookbackMinutes,
    checkedAt: new Date().toISOString(),
  }));
}

function buildSlotEntries(siteName: string, availableSlots?: AvailableSlot[]): SlotEntry[] {
  if (!availableSlots || availableSlots.length === 0) {
    return [{ key: [normalizePart(siteName), 'availability'].join('|') }];
  }

  return availableSlots.map((slot) => ({
    key: [
      normalizePart(siteName),
      normalizePart(slot.date),
      normalizePart(slot.time),
      normalizePart(slot.facility),
    ].join('|'),
    slot,
  }));
}

function normalizePart(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ');
}

function getDedupeLookbackMinutes(): number {
  const configured = Number(process.env.NOTIFICATION_DEDUPE_MINUTES);
  return Number.isFinite(configured) && configured > 0
    ? configured
    : DEFAULT_DEDUPE_MINUTES;
}

async function findRecentlyReportedSlotKeys(
  siteName: string,
  candidateSlotKeys: string[],
  lookbackMinutes: number
): Promise<string[]> {
  const cutoffMs = Date.now() - lookbackMinutes * 60 * 1000;
  const recentKeys = getInMemoryRecentlyReportedSlotKeys(candidateSlotKeys, cutoffMs);

  try {
    const cloudLogKeys = await queryCloudLoggingForReportedSlotKeys(siteName, cutoffMs);
    for (const key of cloudLogKeys) {
      if (candidateSlotKeys.includes(key)) {
        recentKeys.add(key);
      }
    }
  } catch (error) {
    console.warn('Unable to query Cloud Logging for notification dedupe:', error);
  }

  return [...recentKeys];
}

function getInMemoryRecentlyReportedSlotKeys(
  candidateSlotKeys: string[],
  cutoffMs: number
): Set<string> {
  const recentKeys = new Set<string>();

  for (const [key, reportedAtMs] of inMemoryReportedSlotKeys.entries()) {
    if (reportedAtMs < cutoffMs) {
      inMemoryReportedSlotKeys.delete(key);
      continue;
    }

    if (candidateSlotKeys.includes(key)) {
      recentKeys.add(key);
    }
  }

  return recentKeys;
}

function rememberReportedSlotKeys(slotKeys: string[]): void {
  const now = Date.now();
  for (const key of slotKeys) {
    inMemoryReportedSlotKeys.set(key, now);
  }
}

async function queryCloudLoggingForReportedSlotKeys(
  siteName: string,
  cutoffMs: number
): Promise<Set<string>> {
  const [projectId, accessToken] = await Promise.all([
    getCloudProjectId(),
    getMetadataAccessToken(),
  ]);

  if (!projectId || !accessToken) {
    return new Set();
  }

  const serviceName = process.env.K_SERVICE || 'availability-notifier';
  const filter = [
    'resource.type="cloud_run_revision"',
    `resource.labels.service_name="${escapeLogFilterValue(serviceName)}"`,
    `jsonPayload.event="${SENT_EVENT}"`,
    `jsonPayload.siteName="${escapeLogFilterValue(siteName)}"`,
    `timestamp >= "${new Date(cutoffMs).toISOString()}"`,
  ].join('\n');

  const reportedKeys = new Set<string>();
  let pageToken: string | undefined;

  for (let page = 0; page < 5; page++) {
    const response = await fetch('https://logging.googleapis.com/v2/entries:list', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        resourceNames: [`projects/${projectId}`],
        filter,
        orderBy: 'timestamp desc',
        pageSize: 100,
        pageToken,
      }),
      signal: AbortSignal.timeout(LOG_QUERY_TIMEOUT_MS),
    });

    if (!response.ok) {
      const responseText = await response.text();
      throw new Error(`Cloud Logging query failed with ${response.status}: ${responseText}`);
    }

    const payload = await response.json() as EntriesListResponse;
    for (const entry of payload.entries || []) {
      for (const key of entry.jsonPayload?.slotKeys || []) {
        reportedKeys.add(key);
      }
    }

    if (!payload.nextPageToken) {
      break;
    }

    pageToken = payload.nextPageToken;
  }

  return reportedKeys;
}

async function getCloudProjectId(): Promise<string | undefined> {
  if (process.env.GOOGLE_CLOUD_PROJECT) {
    return process.env.GOOGLE_CLOUD_PROJECT;
  }

  if (process.env.GCLOUD_PROJECT) {
    return process.env.GCLOUD_PROJECT;
  }

  return getMetadataText('/project/project-id');
}

async function getMetadataAccessToken(): Promise<string | undefined> {
  const responseText = await getMetadataText('/instance/service-accounts/default/token');

  if (!responseText) {
    return undefined;
  }

  const tokenResponse = JSON.parse(responseText) as { access_token?: string };
  return tokenResponse.access_token;
}

async function getMetadataText(path: string): Promise<string | undefined> {
  try {
    const response = await fetch(`${METADATA_ROOT}${path}`, {
      headers: { 'Metadata-Flavor': 'Google' },
      signal: AbortSignal.timeout(LOG_QUERY_TIMEOUT_MS),
    });

    if (!response.ok) {
      return undefined;
    }

    return response.text();
  } catch {
    return undefined;
  }
}

function escapeLogFilterValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}
