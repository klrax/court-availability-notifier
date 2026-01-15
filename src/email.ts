import sgMail from '@sendgrid/mail';
import dotenv from 'dotenv';

dotenv.config();

const SENDGRID_API_KEY = process.env.SENDGRID_API_KEY;
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@example.com';
const NOTIFICATION_EMAILS = process.env.NOTIFICATION_EMAILS?.split(',') || [];

if (SENDGRID_API_KEY) {
  sgMail.setApiKey(SENDGRID_API_KEY);
}

export async function sendNotification(
  siteName: string,
  siteUrl: string,
  details?: string
): Promise<void> {
  if (!SENDGRID_API_KEY) {
    console.log('SendGrid API key not configured. Skipping email notification.');
    console.log(`Would have sent notification for: ${siteName}`);
    return;
  }

  if (NOTIFICATION_EMAILS.length === 0) {
    console.log('No notification emails configured. Skipping email notification.');
    return;
  }

  const subject = `🎟️ Availability Alert: ${siteName}`;
  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #2563eb;">Availability Detected!</h2>
      <p>Good news! We detected availability on <strong>${siteName}</strong>.</p>
      <p><a href="${siteUrl}" style="display: inline-block; background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin: 16px 0;">Check Now</a></p>
      ${details ? `<p><strong>Details:</strong> ${details}</p>` : ''}
      <p style="color: #6b7280; font-size: 14px;">This is an automated notification from your Availability Notifier service.</p>
      <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 24px 0;">
      <p style="color: #9ca3af; font-size: 12px;">Checked at: ${new Date().toISOString()}</p>
    </div>
  `;

  const textContent = `
Availability Detected!

Good news! We detected availability on ${siteName}.

Check now: ${siteUrl}

${details ? `Details: ${details}` : ''}

This is an automated notification from your Availability Notifier service.
Checked at: ${new Date().toISOString()}
  `;

  try {
    await sgMail.sendMultiple({
      to: NOTIFICATION_EMAILS,
      from: FROM_EMAIL,
      subject,
      text: textContent,
      html: htmlContent,
    });
    console.log(`Notification sent to ${NOTIFICATION_EMAILS.length} recipients`);
  } catch (error) {
    console.error('Failed to send email notification:', error);
    throw error;
  }
}
