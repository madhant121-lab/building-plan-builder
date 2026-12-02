import mongoose from "mongoose";
import { getEnv } from "@/config/env";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

// Reuse the connection across hot reloads and serverless invocations.
const globalWithCache = globalThis as typeof globalThis & {
  mongooseCache?: MongooseCache;
};
const cache: MongooseCache = (globalWithCache.mongooseCache ??= {
  conn: null,
  promise: null,
});

export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;

  cache.promise ??= mongoose.connect(getEnv().MONGODB_URI, {
    bufferCommands: false,
  });

  try {
    cache.conn = await cache.promise;
  } catch (error) {
    cache.promise = null; // allow retry on next request
    throw error;
  }
  return cache.conn;
}
