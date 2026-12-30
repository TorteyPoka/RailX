import http from 'http';
import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';
import { ensureDemoAccounts, syncTrains } from './demo';
import { PhoneCheck, Ticket, User } from './models';
import { authSettings } from './supabase';
import { initSocket } from './socket';

async function main() {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log('MongoDB connected');
  } catch (err) {
    console.error('\nCould not connect to MongoDB. Check MONGODB_URI in server/.env (placeholders must be replaced).');
    console.error((err as Error).message);
    process.exit(1);
  }
  if ((await authSettings()).mailer_autoconfirm) {
    throw new Error('Turn on "Confirm email" in Supabase (Authentication > Sign In / Providers > Email). Without it anyone can sign up with an email they do not own.');
  }
  await Promise.all([Ticket.init(), User.init(), PhoneCheck.init()]); // Builds the indexes that stop a seat being sold twice or an NID, username or phone being reused.
  console.log(`${await syncTrains()} trains loaded from the timetable`);
  if (config.demoAccounts) {
    if (!config.seedPassword) throw new Error('DEMO_ACCOUNTS needs SEED_PASSWORD');
    await ensureDemoAccounts(config.seedPassword);
  }
  const server = http.createServer(createApp());
  initSocket(server);
  server.listen(config.port, () => console.log(`RailX API listening on http://localhost:${config.port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
