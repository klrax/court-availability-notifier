import { Page } from 'playwright';

export type TimePeriod = 'today' | 'tomorrow' | 'thisweek' | 'thismonth';

export interface SiteCheckResult {
  available: boolean;
  slots?: AvailableSlot[];
}

export interface SiteConfig {
  name: string;
  url: string;
  checkAvailability: (page: Page) => Promise<boolean | SiteCheckResult>;
}

export interface AvailableSlot {
  date: string;
  time: string;
  facility?: string;
}

export interface CheckResult {
  site: string;
  url: string;
  available: boolean;
  checkedAt: string;
  details?: string;
  availableSlots?: AvailableSlot[];
  error?: string;
}
