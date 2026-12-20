// One real MongoDB (in-memory mongod) for the whole run.
// Set MONGOMS_SYSTEM_BINARY=/path/to/mongod to use a locally installed binary instead of downloading one.
import { MongoMemoryServer } from 'mongodb-memory-server';

let server;
export async function setup() {
  server = await MongoMemoryServer.create();
  process.env.MONGODB_URI = server.getUri();
}
export async function teardown() {
  if (server) await server.stop();
}
