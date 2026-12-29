import { ResaleListing, Ticket, Train, User } from './models';
import { HttpError } from './middleware/error';
import { supabase } from './supabase';
import { newTicketCode } from './modules/tickets/rules';
import { bangladeshDate, nextDeparture, runningServices, stationCoordinates } from './modules/trains/timetable';

const DEMO_DRIVER_TRAIN = '702';

const DEMO_USERS = [
  { name: 'Admin User', username: 'demo_admin', email: 'admin@railx.test', role: 'admin' },
  { name: 'Train Master Karim', username: 'demo_driver', email: 'driver@railx.test', role: 'driver' },
  { name: 'Seller Rina', username: 'demo_seller', email: 'seller@railx.test', role: 'passenger' },
  { name: 'Buyer Sajid', username: 'demo_buyer', email: 'buyer@railx.test', role: 'passenger' },
] as const;

/** Adds every intercity train in the current timetable, and updates the ones already saved. Keeps assigned drivers. */
export async function syncTrains(): Promise<number> {
  const services = [...runningServices().values()].filter((service) => service.type === 'intercity');
  await Promise.all(services.map((service) => Train.updateOne(
    { number: service.train },
    { $set: { name: service.name, stations: service.stops.map((stop) => ({ name: stop.station, ...stationCoordinates.get(stop.station) })) } },
    { upsert: true },
  )));
  return services.length;
}

/** Finds or creates the Supabase account for a demo email, with this password. Sends no email. */
async function demoAuthId(email: string, password: string): Promise<string> {
  try {
    return (await supabase<{ id: string }>('/admin/users', { admin: true, body: { email, password, email_confirm: true } })).id;
  } catch (e) {
    if ((e as HttpError).code !== 'email_exists') throw e;
  }
  const { id } = await supabase<{ id: string }>('/admin/generate_link', { admin: true, body: { type: 'magiclink', email } });
  await supabase(`/admin/users/${id}`, { method: 'PUT', admin: true, body: { password } });
  return id;
}

/** Creates the demo accounts, or resets their password. Deletes nothing. New demo sellers also get tickets. */
export async function ensureDemoAccounts(password: string): Promise<void> {
  if (password.length < 8) throw new Error('SEED_PASSWORD must be at least 8 characters');
  const isNew = !(await User.exists({ email: 'seller@railx.test' }));
  for (const { email, username, ...details } of DEMO_USERS) {
    const authId = await demoAuthId(email, password);
    const user = await User.findOneAndUpdate({ email }, { $set: { authId }, $setOnInsert: details }, { upsert: true, new: true });
    if (!user.username) await User.updateOne({ _id: user._id }, { username });
  }
  const driver = await User.findOne({ email: 'driver@railx.test' }).lean();
  await Train.updateOne({ number: DEMO_DRIVER_TRAIN, assignedDriver: null }, { assignedDriver: driver!._id });
  if (isNew) await createDemoTickets();
}

async function createDemoTickets(): Promise<void> {
  const services = runningServices();
  const ownerId = async (email: string) => (await User.findOne({ email }).lean())!._id;
  const seller = await ownerId('seller@railx.test');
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
  await Ticket.updateOne({ _id: listed._id }, { status: 'LISTED' });
  await ResaleListing.create({ ticket: listed._id, seller, askingPrice: 850 });
}
