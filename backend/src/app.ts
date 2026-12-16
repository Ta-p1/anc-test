import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import { DbPool } from './db';
import { createAdminOrdersRouter } from './routes/adminOrders';
import { createOrdersRouter } from './routes/orders';
import { createPlansRouter } from './routes/plans';
import { errorMiddleware } from './utils/http';

export function createApp(db: DbPool): Express {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/health', async (_req: Request, res: Response) => {
    try {
      await db.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (error) {
      console.error('Health check failed:', error);
      res.status(503).json({ status: 'error' });
    }
  });

  app.use('/api/plans', createPlansRouter(db));
  app.use('/api/orders', createOrdersRouter(db));
  app.use('/api/admin/orders', createAdminOrdersRouter(db));

  app.use(errorMiddleware);

  return app;
}
