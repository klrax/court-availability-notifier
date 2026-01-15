import { chromium, Browser, Page } from 'playwright';
import { sendNotification } from './email';
import { SiteConfig, CheckResult } from './types';

const SITES: SiteConfig[] = [
  {
    name: 'WS-SCS Reservation',
    url: 'https://web101.rsv.ws-scs.jp/web/',
    checkAvailability: async (page: Page): Promise<boolean> => {
      // TODO: Implement specific check logic for this site
      // Look for availability indicators, buttons, or text
      // Return true if slots are available
      
      await page.waitForLoadState('networkidle');
      
      // Example: Check if there's an available slot indicator
      // Customize this based on the actual site structure
      const content = await page.content();
      
      // Placeholder logic - customize based on actual site
      const hasAvailability = !content.includes('満席') && !content.includes('予約不可');
      
      return hasAvailability;
    },
  },
  {
    name: 'Roland Garros Tickets',
    url: 'https://tickets.rolandgarros.com/en/decouvrir-nos-offres/a-la-journee',
    checkAvailability: async (page: Page): Promise<boolean> => {
      // TODO: Implement specific check logic for Roland Garros
      // Look for available ticket dates or "Buy" buttons
      
      await page.waitForLoadState('networkidle');
      
      // Example: Check for available tickets
      // Customize this based on the actual site structure
      const buyButtons = await page.locator('button:has-text("Buy"), a:has-text("Buy")').count();
      const availableText = await page.locator('text=/available|in stock/i').count();
      
      return buyButtons > 0 || availableText > 0;
    },
  },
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
        await sendNotification(site.name, site.url, result.details);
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

    const available = await site.checkAvailability(page);

    return {
      site: site.name,
      url: site.url,
      available,
      checkedAt: new Date().toISOString(),
      details: available ? 'Availability detected!' : 'No availability found',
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
