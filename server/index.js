import { resolve } from 'node:path';
import express from 'express';
import { createApp } from './app.js';
import { createRecoveryMailer } from './mail.js';

const production = process.env.NODE_ENV === 'production';
const { app } = createApp({
  databasePath: resolve(process.env.DATABASE_PATH || 'data/clearpath.sqlite'),
  production,
  allowedOrigin: process.env.APP_ORIGIN,
  sendRecoveryEmail: createRecoveryMailer(process.env),
});

if (production) {
  const dist = resolve('dist');
  app.use(express.static(dist));
  app.get('/', (req, res) => res.sendFile(resolve(dist, 'index.html')));
}

const port = Number(process.env.PORT || 3001);
app.listen(port, '127.0.0.1', () => console.log(`Clearpath server listening on 127.0.0.1:${port}`));
