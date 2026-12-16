import type { Request, Response } from 'express';
import { createApp } from '../src/app';
import { createPool, ensureSchema } from '../src/db';

const pool = createPool();
const app = createApp(pool);

let schemaReady: Promise<void> | null = null;

function getSchemaReady(): Promise<void> {
  if (!schemaReady) {
    schemaReady = ensureSchema(pool).catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

export default async function handler(req: Request, res: Response) {
  await getSchemaReady();
  return app(req, res);
}
