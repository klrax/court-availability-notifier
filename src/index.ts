import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { checkAllSites } from './checker';
import { sendNotification } from './email';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

app.get('/', async (req: Request, res: Response) => {
  console.log('Health check endpoint hit');
  res.status(200).send('Availability Notifier Service is running');
});

app.get('/test-email', async (req: Request, res: Response) => {
  console.log('Sending test email...');
  try {
    await sendNotification(
      'テスト通知 (Test Notification)',
      'https://web101.rsv.ws-scs.jp/web/',
      'これはテストメールです。',
      [
        { date: '2026年1月20日', time: '10:00〜12:00', facility: '芝浦中央公園運動場 テニスコートA' },
        { date: '2026年1月21日', time: '15:00〜17:00', facility: '芝浦中央公園運動場 テニスコートB' },
      ]
    );
    res.status(200).json({ success: true, message: 'Test email sent!' });
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

app.get('/check', async (req: Request, res: Response) => {
  console.log('Starting availability check...');
  try {
    const results = await checkAllSites();
    console.log('Check completed:', results);
    res.status(200).json({
      success: true,
      timestamp: new Date().toISOString(),
      results,
    });
  } catch (error) {
    console.error('Error during check:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
