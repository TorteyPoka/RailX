import http from 'http';
import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';
import { initSocket } from './socket';

async function main() {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
    console.log('MongoDB connected');
  } catch (err) {
    console.error('\nCould not connect to MongoDB. Check MONGODB_URI in server/.env (placeholders must be replaced).');
    console.error((err as Error).message);
    process.exit(1);
  }
  const server = http.createServer(createApp());
  initSocket(server);
  server.listen(config.port, () => console.log(`RailX API listening on http://localhost:${config.port}`));
}

main();
