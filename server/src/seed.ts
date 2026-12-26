import mongoose from 'mongoose';
import { config } from './config';
import { ensureDemoAccounts, syncTrains } from './demo';
import { ResaleListing, Ticket, Train, User } from './models';

async function main() {
  const password = config.seedPassword;
  if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (at least 8 characters) in server/.env');

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([ResaleListing.deleteMany({}), Ticket.deleteMany({}), Train.deleteMany({}), User.deleteMany({})]);
  const trains = await syncTrains();
  await ensureDemoAccounts(password);

  console.log(`Seed complete with ${trains} trains. Demo logins (password for all: SEED_PASSWORD from server/.env):`);
  console.log((await User.find().lean()).map((u) => `  ${u.email} (${u.role}, ${u.verificationStatus})`).join('\n'));
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error('Seed failed:', e.message);
  process.exit(1);
});
