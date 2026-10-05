import sgMail from '@sendgrid/mail';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { AvailableSlot } from './types';

dotenv.config();

// SendGrid config
const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;

// Gmail config
const GMAIL_USER = process.env.GMAIL_USER;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;

// Common config
const FROM_EMAIL = process.env.FROM_EMAIL || GMAIL_USER || 'noreply@example.com';
const NOTIFICATION_EMAILS = process.env.NOTIFICATION_EMAILS?.split(',') || [];

// Determine which email provider to use
const EMAIL_PROVIDER = SENDGRID_API_KEY ? 'sendgrid' : (GMAIL_USER && GMAIL_APP_PASSWORD ? 'gmail' : 'none');

if (SENDGRID_API_KEY) {
  sgMail.setApiKey(SENDGRID_API_KEY);
}

// Create Gmail transporter if configured
const gmailTransporter = GMAIL_USER && GMAIL_APP_PASSWORD
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: GMAIL_USER,
        pass: GMAIL_APP_PASSWORD,
      },
    })
  : null;

export async function sendNotification(
  siteName: string,
  siteUrl: string,
  details?: string,
  availableSlots?: AvailableSlot[]
): Promise<boolean> {
  if (EMAIL_PROVIDER === 'none') {
    console.log('No email provider configured. Set SENDGRID_API_KEY or GMAIL_USER + GMAIL_APP_PASSWORD.');
    console.log(`Would have sent notification for: ${siteName}`);
    return false;
  }

  if (NOTIFICATION_EMAILS.length === 0) {
    console.log('No notification emails configured. Skipping email notification.');
    return false;
  }

  console.log(`Using email provider: ${EMAIL_PROVIDER}`);

  // Format available slots for HTML
  const slotsHtml = availableSlots && availableSlots.length > 0
    ? `
      <h3 style="color: #059669; margin-top: 20px;">空き時間 (Available Times):</h3>
      <table style="border-collapse: collapse; width: 100%; margin: 10px 0;">
        <thead>
          <tr style="background-color: #f3f4f6;">
            <th style="border: 1px solid #e5e7eb; padding: 8px; text-align: left;">日付</th>
            <th style="border: 1px solid #e5e7eb; padding: 8px; text-align: left;">時間</th>
            <th style="border: 1px solid #e5e7eb; padding: 8px; text-align: left;">施設</th>
          </tr>
        </thead>
        <tbody>
          ${availableSlots.map(slot => `
            <tr>
              <td style="border: 1px solid #e5e7eb; padding: 8px;">${slot.date}</td>
              <td style="border: 1px solid #e5e7eb; padding: 8px;">${slot.time}</td>
              <td style="border: 1px solid #e5e7eb; padding: 8px;">${slot.facility || '-'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `
    : '';

  // Format available slots for plain text
  const slotsText = availableSlots && availableSlots.length > 0
    ? `\n空き時間 (Available Times):\n${availableSlots.map(slot => 
        `  • ${slot.date} ${slot.time} - ${slot.facility || ''}`
      ).join('\n')}\n`
    : '';

  const subject = `🎾 【港区施設予約】空きが見つかりました - ${siteName}`;
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2563eb;">空きが見つかりました！</h2>
      <p><strong>${siteName}</strong> で空きが見つかりました。</p>
      <p><a href="${siteUrl}" style="display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0;">今すぐ確認</a></p>
      ${slotsHtml}
      ${details ? `<p><strong>詳細:</strong> ${details}</p>` : ''}
      <p style="color: #6b7280; font-size: 14px;">This is an automated notification from your Availability Notifier service.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
      <p style="color: #9ca3af; font-size: 12px;">確認日時: ${new Date().toISOString()}</p>
    </div>
  `;

  const textContent = `
空きが見つかりました！

${siteName} で空きが見つかりました。

今すぐ確認: ${siteUrl}
${slotsText}
${details ? `詳細: ${details}` : ''}

This is an automated notification from your Availability Notifier service.
確認日時: ${new Date().toISOString()}
  `;

  try {
    if (EMAIL_PROVIDER === 'sendgrid') {
      await sgMail.sendMultiple({
        to: NOTIFICATION_EMAILS,
        from: FROM_EMAIL,
        subject,
        text: textContent,
        html: htmlContent,
      });
    } else if (EMAIL_PROVIDER === 'gmail' && gmailTransporter) {
      await gmailTransporter.sendMail({
        from: FROM_EMAIL,
        to: NOTIFICATION_EMAILS.join(','),
        subject,
        text: textContent,
        html: htmlContent,
      });
    }
    console.log(`Notification sent to ${NOTIFICATION_EMAILS.length} recipients via ${EMAIL_PROVIDER}`);
    return true;
  } catch (error) {
    console.error('Failed to send email notification:', error);
    throw error;
  }
}
