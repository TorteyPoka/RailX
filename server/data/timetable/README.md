# Train timetable

The base schedule for measuring train timing. Each dated folder is one edition and takes effect on that date. The newest folder on or before the departure date is used, so old journeys keep their old times.

| File | One row per | Columns |
|---|---|---|
| `stations.csv` | station, shared by all editions | English name, Bangla name, other spellings separated by `;`, latitude, longitude |
| `<date>/trains.csv` | train | number, name, region, type, status, weekly off days, note |
| `<date>/stops.csv` | stop, in travel order | train, station, arrival, departure, note |

Times are Bangladesh time, `HH:MM`, 24-hour. Off days refer to the day the train leaves its first station. Trains the PDF prints without a number use their name instead. `proposed` trains are kept but never matched to a ticket.

Station positions come from [Overture Maps](https://overturemaps.org) (release 2026-12-16, derived from OpenStreetMap, © OpenStreetMap contributors, ODbL). They were matched by name. Stations left blank were not found; the app times them from the timetable, and you can fill them in by hand.

## Loading a new schedule

1. Copy the newest dated folder and rename the copy to the date the change starts, such as `2027-01-15`.
2. Edit the rows that change in `trains.csv` and `stops.csv`. For a new station, add it to `stations.csv`. In Excel, save as "CSV UTF-8".
3. From `server/`, run `npm run timetable:check`. It lists any mistakes, or shows what changed from the previous edition.
4. Restart the server. It refuses to start if a file has mistakes.

## Edition 2025-03-10

Taken from `BD_Rail_Timetable_2026/`, which is Bangladesh Railway's Working Time Table 54. The start date comes from [news reports](https://www.tbsnews.net/node/1089381), not the PDFs. English names are transliterations; the PDFs are in Bangla.

- **Stops:** intercity trains have every stop. Other trains have only the times the PDFs give: first and last station, plus major Western stations.
- **Corrected misprints:** train 784 at Khatra (2249 → 21:49), 796 at Jhikargacha (0921 → 06:21), 786 at Sararchar (2401 → 00:01).
- **PDF disagrees with itself:** where a Western station page differs from the train's own page, the train's own page is used and the other time is in the `note` column. This affects 706, 731, 764, 765, 803, 411, 452, 453, 541 and 542.
- **Unclear direction:** proposed trains 819 and 820 are printed with opposite directions on two pages.
- **Missing a stop:** proposed trains 807 and 808 list 9 middle stops, but the PDF's own count says 10.
- **Indian time:** times at Kolkata and New Jalpaiguri may be Indian time. The PDF does not say.
- **Not included:** trains the PDF lists as suspended, and Chattogram University shuttles, because no times are printed.
