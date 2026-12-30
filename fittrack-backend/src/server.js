import { loadServerConfig } from './config/serverConfig.js';
import { closePool } from './config/db.js';



const { port } = loadServerConfig();
// Load the application after the environment file has been read.
const { default: app } = await import('./app.js');

const server = app.listen(port, () => {
  console.log(`FitTrack backend listening on port ${port}`);
});

function shutdown() {
  server.close(async () => {
    try {
      await closePool();
    } catch {
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
