import { loadServerConfig } from './config/serverConfig.js';
import { loadAuthConfig } from './config/authConfig.js';
import { closePool } from './config/db.js';

const { port, host, nodeEnv } = loadServerConfig();
const authConfig = loadAuthConfig();
// Load the application after the environment file has been read.
const { default: app } = await import('./app.js');

const server = app.listen(port, host, () => {
  console.log(
    `FitTrack backend listening on http://${host}:${port} (env=${nodeEnv}, origin=${authConfig.frontendOrigin})`
  );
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
