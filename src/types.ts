import { Page } from 'playwright';

export interface SiteConfig {
  name: string;
  url: string;
  checkAvailability: (page: Page) => Promise<boolean>;
}

export interface CheckResult {
  site: string;
  url: string;
  available: boolean;
  checkedAt: string;
  details?: string;
  error?: string;
}
