# FitTrack Backend

Phase 2 adds a MySQL 8 schema and catalogue setup to the Express foundation. The frontend remains a separate project.

## Requirements

- Node.js 20 or newer
- MySQL 8.0.16 or newer
- A local MySQL account with access to the configured database

## Configuration

Copy `.env.example` to `.env` and enter the settings for your local MySQL instance. Existing environment variables take precedence. Keep `.env` local.

| Variable | Default or example | Purpose |
| --- | --- | --- |
| `PORT` | `5000` | HTTP port |
| `NODE_ENV` | `development` | Runtime environment |
| `DB_HOST` | `localhost` | MySQL host |
| `DB_PORT` | `3306` | MySQL port |
| `DB_USER` | Required | MySQL account |
| `DB_PASSWORD` | Empty | Local account password |
| `DB_NAME` | `fittrack_db` | Development database |
| `DB_CONNECTION_LIMIT` | `10` | Pool size, from 1 to 100 |
| `DB_TEST_NAME` | `fittrack_test_db` | Dedicated integration database |

## Database setup

From the backend directory, install packages and create the database before applying the schema.

```sh
npm install
npm run db:create
npm run db:schema
npm run db:seed
npm run db:check
```

The schema creates missing tables. It does not alter existing tables. The seed adds missing catalogue entries and leaves existing entries unchanged.

## Run and test

```sh
npm run dev
npm start
npm test
npm run test:mysql
```

`npm test` runs the Phase 1 and configuration tests without MySQL. `npm run test:mysql` creates or uses the dedicated `fittrack_test_db`, applies the schema and seeds it. The test name must differ from `DB_NAME`. Temporary test records are rolled back. The suite does not drop databases or delete existing catalogue records.

The default health address is `http://localhost:5000/api/health`. The health endpoint checks the HTTP application only. Use `npm run db:check` to check the configured database.

## Schema notes

The nine tables use InnoDB, numeric primary keys and date indexes for user logs. Deleting a user cascades to their related records. Deleting a catalogue food or workout clears its log reference while preserving the name snapshot. Food calories are stored per 100 grams and log quantities in grams. Decimal columns retain fractional weights and calories.

No authentication, frontend integration or fitness API endpoints are included in this phase.
