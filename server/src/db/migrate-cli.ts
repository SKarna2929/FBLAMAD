import { loadConfig } from '../config';
import { connectPostgres } from './database';
import { migrate } from './migrate';

// `npm run migrate` — run before starting a new version of the API.
const config = loadConfig();
if (!config.databaseUrl) throw new Error('DATABASE_URL is required to run migrations.');
// Migrations run as the owning role (no app role), so they can create tables and policies.
const db = connectPostgres({ connectionString: config.databaseUrl, max: 1, appRole: null, ssl: config.databaseSsl });
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
} finally {
  await db.close();
}
