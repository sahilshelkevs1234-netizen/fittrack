import { validateDatabaseName } from '../src/config/db.js';

export function testDatabaseConfig(config, name = 'fittrack_test_db') {
  validateDatabaseName(name, 'DB_TEST_NAME');
  if (name !== 'fittrack_test_db' || name.toLowerCase() === config.database.toLowerCase()) {
    throw new Error('Integration tests require fittrack_test_db, separate from DB_NAME.');
  }
  return { ...config, database: name };
}
