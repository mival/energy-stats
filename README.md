# energy-stats

A small web app to record meter readings of electricity, gas and water, and to see the consumption.
The user interface is in Czech (default) and English.

- Record readings for all meters of a place on one screen. The screen works well on a phone.
- Read the value from a photo of the meter (OCR):
  1. On the device with the Chrome built-in AI (Prompt API), when the model is on the device.
  2. On the server with a Claude vision model, when `ANTHROPIC_API_KEY` is set.
  3. Otherwise, type the value. The app keeps the photo with the reading.
- Consumption between readings, the daily average, and monthly values with a comparison of years.
  The app calculates the monthly values with linear interpolation between readings.
- Prices and monthly advance payments for each meter. The app calculates the cost of each billing year and estimates the refund or the extra payment.
  The billing year can start in any month, as on the bill of the supplier.
- Two-tariff electricity meters (VT and NT). Each reading has a value for each tariff, and each tariff can have its own price.
  The consumption is the sum of the two tariffs.
- A forecast of the current year from the real months, last year and the average.
- A reading reminder: each place has an interval in days (default 30, 0 turns it off).
  The overview marks a meter when its reading is due and shows the date of the next reading for the other meters.
  When SMTP is set, the app also sends an email reminder (see "Email reminders").
- Weather normalization of gas consumption (optional): the consumption of each year for an average winter, from Open-Meteo temperatures.
- Edit and delete readings. A warning shows when a value is much higher than usual.
- Meter replacement: record the final value of the old meter and the first value of the new meter.
- Places with more than one member (a household), CSV import and export.
- A full backup of your data as one JSON file (page Account), and a restore from it. The photos are optional.
  The backup has your places, meters, readings, prices, advance payments and invoices. It does not have users, members or passwords.
  The restore can create all places as new places, or add the data to the places and meters with the same name.
  It never changes or deletes existing data. In the merge mode it skips readings at a time that the meter already has.
- Real invoices of the supplier, compared with the consumption and the cost that the app calculates for the same period.
- Login with email and password, or with a passkey (fingerprint, face or device PIN). There is no public registration. An admin creates the users.
  Each user creates and manages the passkeys on the page Account.
- Install the app on a phone or a computer (web app manifest). The app opens pages that you opened before also without a network.
  Readings that you save offline stay in the device (IndexedDB). The app sends them when the device is online again.
- A delete of a place or a meter asks for the password or a passkey again. After a check, deletes work for 5 minutes.

Planned: a comparison with Home Assistant energy statistics.

## Stack

Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind CSS 4, PostgreSQL with Drizzle ORM, zod, Biome, Vitest.
For local work without Docker, the app can use [PGlite](https://pglite.dev) (an embedded Postgres in a folder).

## Local start

You need Node.js 24.

```sh
cp .env.example .env     # set ADMIN_EMAIL and ADMIN_PASSWORD
npm ci
npm run db:migrate       # creates the tables and the first admin user
npm run db:seed          # optional: a demo place with two years of readings
npm run dev              # http://localhost:3000
```

The default `DATABASE_URL=pglite:./.data/pglite` keeps the database in the `.data` folder.
To use PostgreSQL, set `DATABASE_URL=postgres://user:password@host:5432/db`.

## Environment variables

| Variable                                      | Required      | Description                                                                                                                                          |
| --------------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                | yes           | `postgres://…` or `pglite:<folder>`                                                                                                                  |
| `APP_PUBLIC_URL`                              | in production | Public URL without a slash at the end. With `https://`, the session cookie gets the `Secure` flag and the `__Host-` prefix. Passkeys use its domain. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | first start   | The migration creates this admin user when the database has no users.                                                                                |
| `ANTHROPIC_API_KEY`                           | no            | Turns on the OCR on the server.                                                                                                                      |
| `OCR_MODEL`                                   | no            | Claude model for the OCR. Default: `claude-opus-5-5`. A cheaper option is `claude-haiku-5-5`.                                                        |
| `SESSION_TTL_DAYS`                            | no            | Session length in days. Default: 60.                                                                                                                 |
| `SMTP_HOST`, `SMTP_FROM`                      | no            | Turn on the email reminders. Example of `SMTP_FROM`: `Energie <energie@example.com>`.                                                                |
| `SMTP_PORT`, `SMTP_SECURE`                    | no            | Default: 587 with STARTTLS. For port 465, set `SMTP_SECURE=true`.                                                                                    |
| `SMTP_USER`, `SMTP_PASSWORD`                  | no            | SMTP login, when the server needs one.                                                                                                               |
| `HASS_URL`, `HASS_TOKEN`                      | no            | Turn on the comparison with Home Assistant: the base URL (without `/api`) and a long-lived access token.                                             |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`       | no            | Turn on the push notifications of reading reminders. Make the keys with `npx web-push generate-vapid-keys`.                                          |
| `VAPID_SUBJECT`                               | no            | A `mailto:` address or an https URL of the operator, for the push services. Default: `APP_PUBLIC_URL`.                                               |
| `WEATHER_ENABLED`                             | no            | `1` turns on the weather normalization of gas consumption (see "Weather normalization").                                                             |
| `OPEN_METEO_API_KEY`                          | no            | Key of the paid Open-Meteo plan. Without it the app uses the free API (for non-commercial use).                                                      |
| `TZ`                                          | no            | Time zone for the monthly values. The Docker image uses `Europe/Prague`.                                                                             |

## Commands

| Command                           | What it does                                               |
| --------------------------------- | ---------------------------------------------------------- |
| `npm run dev`                     | Development server                                         |
| `npm run build`                   | Production build (`output: standalone`)                    |
| `npm run lint` / `npm run format` | Biome check / fix                                          |
| `npm run typecheck`               | TypeScript check                                           |
| `npm test`                        | Unit tests (Vitest)                                        |
| `npm run db:generate`             | Make a migration from changes in `src/server/db/schema.ts` |
| `npm run db:migrate`              | Run the migrations                                         |
| `npm run db:seed`                 | Add demo data                                              |

## Deployment with Docker

The `Dockerfile` makes a small image. At start, the container runs the migrations and then the server on port 3000.
Health check: `GET /healthz`.

GitHub Actions builds the image `ghcr.io/<owner>/energy-stats` on each push to `main`.

With Docker Compose (the app and PostgreSQL):

```sh
cp .env.example .env     # set APP_PUBLIC_URL, ADMIN_*, POSTGRES_PASSWORD
docker compose up -d
```

With [Dokploy](https://dokploy.com):

1. Create a PostgreSQL service and copy its internal connection URL.
2. Create an application from the Docker image `ghcr.io/<owner>/energy-stats:latest` (or from this repository with the Dockerfile).
3. Set the environment variables. Set the domain and HTTPS.
4. Optional: save the Dokploy deploy webhook URL as the repository secret `DOKPLOY_WEBHOOK_URL`. The "Docker image" workflow then calls it after the image push.

## Email reminders

When `SMTP_HOST` and `SMTP_FROM` are set, the server checks the due readings each hour from 8:00 to 20:00 (time zone `TZ`).

- Each member of a place gets one email with all due meters.
- The next email about a meter comes after a new reading, or after 7 days when the reading is still due.
- Each user can turn off the emails and send a test email on the page Account.

Without SMTP the app sends no email, and the page Account does not show these settings.

Example for a Seznam.cz mailbox:

```sh
SMTP_HOST=smtp.seznam.cz
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=name@seznam.cz
SMTP_PASSWORD=...           # the mailbox password, or an application password with two-step login
SMTP_FROM="Energie <name@seznam.cz>"   # the address must be the same as SMTP_USER
```

Use the same pattern for other providers. Most of them refuse a sender address that is not the login address.

## Home Assistant comparison

The meter page can show the monthly consumption from the readings next to the long-term statistics of a Home Assistant entity.

1. In Home Assistant, create a long-lived access token (Profile → Security). A user without admin rights is enough.
2. Set `HASS_URL` and `HASS_TOKEN`. The server must reach the URL.
3. In the meter settings, set the entity (for example `sensor.energy_meter`) and the conversion.
   The conversion is the number of entity units for one meter unit. For gas in kWh and a meter in m³, it is about 10.75. Else it is 1.

How it works:

- The server reads the hourly change of the entity over the WebSocket API (`recorder/statistics_during_period`). The entity must have long-term statistics (`state_class`).
- It adds the hours into months. It leaves out negative changes and false jumps (an hour above 10 times the 99th percentile). The card shows how many hours it left out.
- It keeps the answer for 1 hour.
- A counter that starts later than the readings shows only the months that Home Assistant has.

## Push notifications

When `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` are set, each user can turn on notifications for a device on the page Account.

- The reminder check (each hour from 8:00 to 20:00) sends one notification to each device of a user with due meters.
- It works with or without SMTP. A user with email and push gets both.
- On an iPhone or iPad, notifications work only in the app added to the home screen (iOS 16.4 or later).
- The app deletes a device when the push service answers that it does not know it any more.

## Weather normalization

A cold winter needs more gas than a mild one. The normalization shows the gas consumption of each year for an average winter, so you can compare the years.

1. Set `WEATHER_ENABLED=1`.
2. Set the latitude and the longitude of the place in its settings.
3. Open a gas meter. The card "Weather normalization" shows the result.

How it works:

- The server downloads the daily mean temperatures from the [Open-Meteo](https://open-meteo.com) archive. It sends only the location, rounded to 2 decimals (about 1 km).
- The database keeps the temperatures. The server downloads only the missing days.
- Heating degree days: for each day with a mean temperature below 13 °C, 20 °C minus the mean temperature.
- The app fits the monthly consumption as a base load per day plus a part for each degree day.
- Then it changes each full year to the average degree days of the last 10 years.

The free Open-Meteo API is for non-commercial use. For other use, set `OPEN_METEO_API_KEY`.

## CSV format

The import reads two formats. The separator can be `;` or `,`. A first row that is not data is a header.

- Short: `date;value;note`.
- Full (the export format): `date;value;type;old_meter_final_value;source;note;value_low;old_meter_final_value_low`.
  The last two columns are the NT values of a two-tariff meter. They are empty for other meters. The import also reads the full format without these two columns.

A date is `YYYY-MM-DD` or `D. M. YYYY`, with an optional time `HH:MM`. A decimal comma is permitted.

## Photo OCR

The client makes each photo smaller (longest side 1600 px, JPEG) before the upload.
The database stores the photos (table `reading_photos`), so a database backup includes them.

The Chrome Prompt API with image input is available only in some Chrome versions and on some hardware.
The app uses it only when the model is on the device already (`availability() === "available"`). It does not start the model download.

The server OCR sends the photo to the Anthropic API. Do not set `ANTHROPIC_API_KEY` if you do not want this.

## License

[MIT](LICENSE)
