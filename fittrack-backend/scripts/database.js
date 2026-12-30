import { checkDatabase, closePool, getPool, loadDatabaseConfig } from '../src/config/db.js';
import { applySchema, applySessionsMigration, createDatabase, seedCatalogue } from '../database/tasks.js';

try {
  const config = loadDatabaseConfig();
  const command = process.argv[2];
  if (command === 'create') {
    await createDatabase(config);
    console.log('Database is ready.');
  } else if (command === 'schema') {
    await applySchema(getPool());
    console.log('Schema applied.');
  } else if (command === 'migrate') {
    await applySessionsMigration(getPool());
    console.log('Sessions migration applied.');
  } else if (command === 'seed') {
    await seedCatalogue(getPool());
    console.log('Catalogue seeded.');
  } else if (command === 'check') {
    await checkDatabase();
    console.log('MySQL connection is working.');
  } else {
    throw new Error('Choose create, schema, migrate, seed or check.');
  }
} catch (error) {
  console.error(error.code ? `Database operation failed (${error.code}).` : error.message);
  process.exitCode = 1;
} finally {
  await closePool();
}
