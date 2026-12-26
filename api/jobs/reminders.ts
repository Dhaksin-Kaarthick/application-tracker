import { handleSchedule } from '@vercel/schedules';
import { env, openDatabase } from '../../server/config.ts';
import { gmailSender, sendDueReminders } from '../../server/email.ts';

const db = openDatabase();

// Private: only Vercel's scheduler can start this.
export const POST = handleSchedule(async () => {
  const send = gmailSender(env('GMAIL_USER'), env('GMAIL_APP_PASSWORD'));
  const result = await sendDueReminders(db, send, env('APP_URL').replace(/\/$/, ''), Number(process.env.DAILY_EMAIL_LIMIT ?? 80));
  console.log(`Reminder emails: ${result.sent} sent, ${result.failed} failed`);
});
