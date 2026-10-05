import { chromium, Browser, Page } from 'playwright';
import { sendNotification } from './email';
import {
  getNotificationDedupeResult,
  logAvailabilityNotification,
  logSkippedDuplicateNotification,
} from './notificationLog';
import { SiteConfig, CheckResult, TimePeriod, AvailableSlot, SiteCheckResult } from './types';

// Configuration for WS-SCS site
const WS_SCS_CONFIG = {
  timePeriod: (process.env.WS_SCS_TIME_PERIOD as TimePeriod) || 'thisweek',
  location: process.env.WS_SCS_LOCATION || '4000_70300',      // 芝浦中央公園運動場
  purpose: process.env.WS_SCS_PURPOSE || '2000_2000040',      // テニス
  // Courts to check (values of #facility-select on the results page).
  // Default: テニスコートＡ, Ｂ, Ｃ, Ｄ
  courts: (process.env.WS_SCS_COURTS || '70300070,70300080,70300090,70300100')
    .split(',')
    .map((court) => court.trim())
    .filter(Boolean),
};

// Map time period to the radio button ID
const TIME_PERIOD_MAP: Record<TimePeriod, string> = {
  today: 'today',
  tomorrow: 'tomorrow',
  thisweek: 'thisweek',
  thismonth: 'thismonth',
};

// Convert time code to readable time
const TIME_CODE_MAP: Record<string, string> = {
  '10': '8:00〜10:00',
  '20': '10:00〜12:00',
  '30': '12:00〜13:00',
  '40': '13:00〜15:00',
  '50': '15:00〜17:00',
  '60': '17:00〜19:00',
  '70': '19:00〜21:00',
};

// The results page shows one court at a time. Switching #facility-select
// reloads the calendar via AJAX; wait until the caption shows the new court.
async function selectCourt(page: Page, courtCode: string): Promise<void> {
  const select = page.locator('#facility-select');
  if (await select.inputValue() === courtCode) {
    return;
  }

  const courtName = (await select.locator(`option[value="${courtCode}"]`).textContent())?.trim();
  if (!courtName) {
    throw new Error(`Court ${courtCode} not found in #facility-select`);
  }

  await select.selectOption(courtCode);
  await page.locator('#week-info caption', { hasText: courtName }).waitFor({ timeout: 15000 });
  await page.waitForLoadState('networkidle');
}

// Extract available slots from the calendar currently shown on the page
async function extractSlots(page: Page): Promise<AvailableSlot[]> {
  // Available slots show: calendar_available_outline.svg (空き)
  // Partially available: calendar_few-available_outline.svg (一部空き)
  // Booked slots show: calendar_full_outline.svg (予約あり)
  const noResultsVisible = await page.locator('#aki-notfound:not(.display-none)').count() > 0;
  if (noResultsVisible) {
    return [];
  }

  const slots: AvailableSlot[] = [];
  const facilityName = (await page.locator('#week-info caption').textContent())?.trim() || '';

  // Get all available cells within the results table only (the legend uses the same icons)
  const availableCells = page.locator('#week-info td:has(img[src*="calendar_available_outline"]), #week-info td:has(img[src*="calendar_few-available_outline"])');
  const cellCount = await availableCells.count();

  for (let i = 0; i < cellCount; i++) {
    const cellId = await availableCells.nth(i).getAttribute('id');

    if (cellId) {
      // Cell ID format: YYYYMMDD_TimeCode (e.g., 20260117_10)
      const dateStr = cellId.substring(0, 8);
      const timeCode = cellId.substring(9);

      // Convert date to Japanese format
      const year = dateStr.substring(0, 4);
      const month = dateStr.substring(4, 6);
      const day = dateStr.substring(6, 8);
      const japaneseDate = `${year}年${parseInt(month)}月${parseInt(day)}日`;

      slots.push({
        date: japaneseDate,
        time: TIME_CODE_MAP[timeCode] || timeCode,
        facility: facilityName,
      });
    }
  }

  return slots;
}

const SITES: SiteConfig[] = [
  {
    name: 'WS-SCS Reservation (港区施設予約)',
    url: 'https://web101.rsv.ws-scs.jp/web/',
    checkAvailability: async (page: Page): Promise<SiteCheckResult> => {
      await page.waitForLoadState('networkidle');
      
      // Step 1: Select time period (default: thisweek)
      const timePeriodId = TIME_PERIOD_MAP[WS_SCS_CONFIG.timePeriod];
      await page.click(`label[for="${timePeriodId}"]`);
      await page.waitForTimeout(1000);
      
      // Step 2: Select location from config
      await page.selectOption('#bname', WS_SCS_CONFIG.location);
      await page.waitForTimeout(1000);
      
      // Step 3: Select purpose from config
      await page.selectOption('#purpose', WS_SCS_CONFIG.purpose);
      await page.waitForTimeout(1000);
      
      // Step 4: Click search button
      await page.click('#btn-go');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(3000);
      
      // Step 5: Check each court's calendar for availability
      const slots: AvailableSlot[] = [];
      let failedCourts = 0;

      for (const courtCode of WS_SCS_CONFIG.courts) {
        try {
          await selectCourt(page, courtCode);
          const courtSlots = await extractSlots(page);
          console.log(`Court ${courtCode}: ${courtSlots.length} available slot(s)`);
          slots.push(...courtSlots);
        } catch (error) {
          failedCourts++;
          console.error(`Error checking court ${courtCode}:`, error);
        }
      }

      if (failedCourts === WS_SCS_CONFIG.courts.length) {
        throw new Error('Failed to check all courts');
      }

      return { available: slots.length > 0, slots };
    },
  },
  // Roland Garros checker - uncomment when ticket site opens
  // {
  //   name: 'Roland Garros Tickets',
  //   url: 'https://tickets.rolandgarros.com/en/decouvrir-nos-offres/a-la-journee',
  //   checkAvailability: async (page: Page): Promise<boolean> => {
  //     // TODO: Implement specific check logic when site opens
  //     await page.waitForLoadState('networkidle');
  //     const buyButtons = await page.locator('button:has-text("Buy"), a:has-text("Buy")').count();
  //     return buyButtons > 0;
  //   },
  // },
];

export async function checkAllSites(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
      ],
    });

    for (const site of SITES) {
      const result = await checkSite(browser, site);
      results.push(result);

      if (result.available) {
        const dedupeResult = await getNotificationDedupeResult(site.name, result.availableSlots);

        if (!dedupeResult.shouldNotify) {
          logSkippedDuplicateNotification(site.name, site.url, dedupeResult);
          continue;
        }

        const sent = await sendNotification(
          site.name,
          site.url,
          result.details,
          dedupeResult.slotsToNotify
        );

        if (sent) {
          const sentSlotKeys = dedupeResult.candidateSlotKeys.filter(
            (key) => !dedupeResult.skippedSlotKeys.includes(key)
          );
          logAvailabilityNotification(
            site.name,
            site.url,
            result.details,
            dedupeResult.slotsToNotify,
            sentSlotKeys
          );
        }
      }
    }
  } catch (error) {
    console.error('Browser error:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }

  return results;
}

async function checkSite(browser: Browser, site: SiteConfig): Promise<CheckResult> {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });
  
  const page = await context.newPage();

  try {
    console.log(`Checking ${site.name}...`);
    
    await page.goto(site.url, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    });

    const result = await site.checkAvailability(page);
    
    // Handle both boolean and SiteCheckResult return types
    const isAvailable = typeof result === 'boolean' ? result : result.available;
    const slots = typeof result === 'boolean' ? undefined : result.slots;

    return {
      site: site.name,
      url: site.url,
      available: isAvailable,
      checkedAt: new Date().toISOString(),
      details: isAvailable ? '空きが見つかりました！' : '空きなし',
      availableSlots: slots,
    };
  } catch (error) {
    console.error(`Error checking ${site.name}:`, error);
    return {
      site: site.name,
      url: site.url,
      available: false,
      checkedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  } finally {
    await context.close();
  }
}

// Allow running directly for testing
if (require.main === module) {
  checkAllSites()
    .then((results) => {
      console.log('Results:', JSON.stringify(results, null, 2));
      process.exit(0);
    })
    .catch((error) => {
      console.error('Failed:', error);
      process.exit(1);
    });
}
