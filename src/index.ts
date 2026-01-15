import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import { checkAllSites } from './checker';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;

app.get('/', async (req: Request, res: Response) => {
  console.log('Health check endpoint hit');
  res.status(200).send('Availability Notifier Service is running');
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
