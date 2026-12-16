import 'dotenv/config';
import { createApp } from './app';
import { createPool, ensureSchema } from './db';

const port = Number(process.env.PORT || 4000);
const pool = createPool();
const app = createApp(pool);

ensureSchema(pool)
  .then(() => {
    const server = app.listen(port, () => {
      console.log(`Backend listening on port ${port}`);
    });

    const shutdown = async () => {
      server.close(async () => {
        await pool.end();
        process.exit(0);
      });
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  })
  .catch((err) => {
    console.error('Failed to initialize database schema:', err);
    process.exit(1);
  });
