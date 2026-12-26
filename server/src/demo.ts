import bcrypt from 'bcryptjs';
import { ResaleListing, Ticket, Train, User } from './models';
import { newTicketCode } from './modules/tickets/rules';
import { bangladeshDate, nextDeparture, runningServices } from './modules/trains/timetable';

const DEMO_DRIVER_TRAIN = '702';

// Coordinates are approximate. Other stations have none yet, so the map leaves them out.
const COORDINATES: Record<string, { lat: number; lng: number }> = {
  Dhaka: { lat: 23.7329, lng: 90.4255 },
  Cumilla: { lat: 23.4619, lng: 91.1845 },
  Feni: { lat: 23.0159, lng: 91.3976 },
  Chattogram: { lat: 22.3303, lng: 91.8312 },
  'Bhairab Bazar': { lat: 24.0524, lng: 90.978 },
  Sreemangal: { lat: 24.3065, lng: 91.7296 },
  Sylhet: { lat: 24.8949, lng: 91.8687 },
};

const DEMO_USERS = [
  { name: 'Admin User', email: 'admin@railx.test', role: 'admin', verificationStatus: 'VERIFIED' },
  { name: 'Driver Karim', email: 'driver@railx.test', role: 'driver', verificationStatus: 'VERIFIED' },
  { name: 'Seller Rina', email: 'seller@railx.test', role: 'passenger', verificationStatus: 'VERIFIED' },
  { name: 'Buyer Sajid', email: 'buyer@railx.test', role: 'passenger', verificationStatus: 'VERIFIED' },
  { name: 'Pending Pia', email: 'pending@railx.test', role: 'passenger', verificationStatus: 'PENDING' },
] as const;

/** Adds every intercity train in the current timetable, and updates the ones already saved. Keeps assigned drivers. */
export async function syncTrains(): Promise<number> {
  const services = [...runningServices().values()].filter((service) => service.type === 'intercity');
  await Promise.all(services.map((service) => Train.updateOne(
    { number: service.train },
    { $set: { name: service.name, stations: service.stops.map((stop) => ({ name: stop.station, ...COORDINATES[stop.station] })) } },
    { upsert: true },
  )));
  return services.length;
}

/** Creates the demo accounts, or resets their password. Deletes nothing. New demo sellers also get tickets. */
export async function ensureDemoAccounts(password: string): Promise<void> {
  if (password.length < 8) throw new Error('SEED_PASSWORD must be at least 8 characters');
  const passwordHash = await bcrypt.hash(password, 12);
  const isNew = !(await User.exists({ email: 'seller@railx.test' }));
  for (const { email, ...details } of DEMO_USERS) {
    await User.updateOne({ email }, { $set: { passwordHash }, $setOnInsert: details }, { upsert: true });
  }
  const driver = await User.findOne({ email: 'driver@railx.test' }).lean();
  await Train.updateOne({ number: DEMO_DRIVER_TRAIN, assignedDriver: null }, { assignedDriver: driver!._id });
  if (isNew) await createDemoTickets();
}

async function createDemoTickets(): Promise<void> {
  const services = runningServices();
  const ownerId = async (email: string) => (await User.findOne({ email }).lean())!._id;
  const [seller, pending] = await Promise.all([ownerId('seller@railx.test'), ownerId('pending@railx.test')]);
  const issue = async (owner: unknown, number: string, hoursAhead: number, seat: string, seatClass: string, price: number) => {
    const train = await Train.findOne({ number }).lean();
    const service = services.get(number);
    if (!train || !service) throw new Error(`Train ${number} is not in the current timetable`);
    const departureTime = nextDeparture(service, new Date(Date.now() + hoursAhead * 3_600_000));
    return Ticket.create({
      ticketCode: newTicketCode(), owner, train: train._id,
      from: service.stops[0].station, to: service.stops[service.stops.length - 1].station,
      departureTime, runDate: bangladeshDate(departureTime),
      seat, seatClass, originalPrice: price, history: [{ event: 'ISSUED_DEMO', to: owner }],
    });
  };
  await issue(seller, '702', 24, 'GA-12', 'SNIGDHA', 900);
  await issue(seller, '709', 24, 'GHA-07', 'AC_CHAIR', 1100);
  const listed = await issue(seller, '702', 48, 'GA-03', 'SNIGDHA', 900);
  await issue(pending, '709', 24, 'KA-01', 'S_CHAIR', 500);
  await Ticket.updateOne({ _id: listed._id }, { status: 'LISTED' });
  await ResaleListing.create({ ticket: listed._id, seller, askingPrice: 850 });
}
