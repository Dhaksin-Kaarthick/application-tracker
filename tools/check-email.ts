// Checks a Gmail address and app password with Google. Sends nothing, saves nothing, and hides the password.
// Usage: node tools/check-email.ts
import nodemailer from 'nodemailer';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!hidden) process.stdout.write(chunk);
    done();
  },
});
const prompt = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = prompt[Symbol.asyncIterator]();
const ask = async (question: string, secret = false) => {
  process.stdout.write(question);
  hidden = secret;
  const { value } = await lines.next();
  if (secret) process.stdout.write('\n');
  hidden = false;
  return String(value ?? '');
};

const user = (await ask('Tracker Gmail address: ')).trim();
const pass = (await ask('App password (stays hidden): ', true)).replace(/\s/g, '');
prompt.close();

if (!/^[^@\s]+@[^@\s]+$/.test(user)) console.log('\nThat isn’t a full email address. Include everything, such as name@gmail.com.');
else if (!/^[a-z]{16}$/i.test(pass)) {
  console.log(`\nThat isn’t an app password: it should be 16 letters, and this has ${pass.length} characters${/[^a-z]/i.test(pass) ? ', not all letters' : ''}.`);
} else {
  try {
    await nodemailer.createTransport({ host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass } }).verify();
    console.log('\nThey work. Save exactly these two in Supabase and in Vercel.');
  } catch (error) {
    const { responseCode, message } = error as { responseCode?: number; message: string };
    console.log(
      responseCode === 535
        ? '\nGmail refused them. The app password was made in a different Google account, was deleted, or has a typo. Make a new one while signed in to this address.'
        : `\nCouldn’t check: ${message}`,
    );
  }
}
