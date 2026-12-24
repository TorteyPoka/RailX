import { loadTimetables, Service, Timetable } from './modules/trains/timetable';

const describe = (service: Service) => [
  `name ${service.name}`,
  `status ${service.status}`,
  `off days ${service.offDays.join(' ') || 'none'}`,
  ...service.stops.map((stop) => `${stop.station} ${stop.arrival ?? '-----'} ${stop.departure ?? '-----'}`),
];

function printChanges(before: Timetable, after: Timetable) {
  console.log(`\nChanges from ${before.effectiveFrom} to ${after.effectiveFrom}:`);
  let changes = 0;
  for (const train of new Set([...before.services.keys(), ...after.services.keys()])) {
    const old = before.services.get(train);
    const now = after.services.get(train);
    const oldLines = old ? describe(old) : [];
    const newLines = now ? describe(now) : [];
    const removed = oldLines.filter((line) => !newLines.includes(line));
    const added = newLines.filter((line) => !oldLines.includes(line));
    if (!removed.length && !added.length && oldLines.join() === newLines.join()) continue;
    changes++;
    console.log(`\n${train} ${(now ?? old)!.name}${!old ? ' (new train)' : !now ? ' (removed)' : ''}`);
    if (old && now) {
      for (const line of removed) console.log(`  - ${line}`);
      for (const line of added) console.log(`  + ${line}`);
      if (!removed.length && !added.length) console.log('  stops are in a different order');
    }
  }
  console.log(changes ? `\n${changes} trains changed.` : 'No trains changed.');
}

try {
  const { timetables } = loadTimetables();
  for (const { effectiveFrom, services } of timetables) {
    const stops = [...services.values()].reduce((total, service) => total + service.stops.length, 0);
    console.log(`${effectiveFrom}: OK, ${services.size} trains, ${stops} stops`);
  }
  if (timetables.length > 1) printChanges(timetables[timetables.length - 2], timetables[timetables.length - 1]);
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
