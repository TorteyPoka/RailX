import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { config } from './config';
import { ResaleListing, Ticket, Train, User } from './models';
import { newTicketCode } from './modules/tickets/rules';

async function main() {
  const password = config.seedPassword;
  if (!password || password.length < 8) throw new Error('Set SEED_PASSWORD (at least 8 characters) in server/.env');

  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  await Promise.all([ResaleListing.deleteMany({}), Ticket.deleteMany({}), Train.deleteMany({}), User.deleteMany({})]);

  const passwordHash = await bcrypt.hash(password, 12);
  const mk = (name: string, email: string, role: string, verificationStatus: string) =>
    User.create({ name, email, role, verificationStatus, passwordHash });
  const [admin, driver, seller, buyer, pending] = await Promise.all([
    mk('Admin User', 'admin@railx.test', 'admin', 'VERIFIED'),
    mk('Driver Karim', 'driver@railx.test', 'driver', 'VERIFIED'),
    mk('Seller Rina', 'seller@railx.test', 'passenger', 'VERIFIED'),
    mk('Buyer Sajid', 'buyer@railx.test', 'passenger', 'VERIFIED'),
    mk('Pending Pia', 'pending@railx.test', 'passenger', 'PENDING'),
  ]);

  const dhakaCtg = await Train.create({
    name: 'Suborno Express', number: '701', assignedDriver: driver._id,
    stations: [
      { name: 'Dhaka (Kamalapur)', lat: 23.7329, lng: 90.4255 },
      { name: 'Cumilla', lat: 23.4619, lng: 91.1845 },
      { name: 'Feni', lat: 23.0159, lng: 91.3976 },
      { name: 'Chattogram', lat: 22.3303, lng: 91.8312 },
    ],
  });
  const dhakaSylhet = await Train.create({
    name: 'Parabat Express', number: '709',
    stations: [
      { name: 'Dhaka (Kamalapur)', lat: 23.7329, lng: 90.4255 },
      { name: 'Bhairab', lat: 24.0524, lng: 90.978 },
      { name: 'Srimangal', lat: 24.3065, lng: 91.7296 },
      { name: 'Sylhet', lat: 24.8949, lng: 91.8687 },
    ],
  });

  const dep = (hours: number) => new Date(Date.now() + hours * 3_600_000);
  const mkTicket = (owner: unknown, train: any, from: string, to: string, hours: number, seat: string, seatClass: string, price: number) =>
    Ticket.create({ ticketCode: newTicketCode(), owner, train: train._id, from, to, departureTime: dep(hours), seat, seatClass, originalPrice: price, history: [{ event: 'ISSUED_DEMO', to: owner }] });

  await mkTicket(seller._id, dhakaCtg, 'Dhaka', 'Chattogram', 30, 'B-12', 'SNIGDHA', 900);
  await mkTicket(seller._id, dhakaSylhet, 'Dhaka', 'Sylhet', 36, 'KA-07', 'AC_CHAIR', 1100);
  const listed = await mkTicket(seller._id, dhakaCtg, 'Dhaka', 'Chattogram', 48, 'C-03', 'SNIGDHA', 900);
  await mkTicket(pending._id, dhakaSylhet, 'Dhaka', 'Sylhet', 40, 'D-01', 'S_CHAIR', 500);
  await Ticket.updateOne({ _id: listed._id }, { status: 'LISTED' });
  await ResaleListing.create({ ticket: listed._id, seller: seller._id, askingPrice: 850 });

  console.log('Seed complete. Demo logins (password for all: SEED_PASSWORD from server/.env):');
  console.log([admin, driver, seller, buyer, pending].map((u) => `  ${u.email} (${u.role}, ${u.verificationStatus})`).join('\n'));
  await mongoose.disconnect();
}

main().catch((e) => {
  console.error('Seed failed:', e.message);
  process.exit(1);
});
