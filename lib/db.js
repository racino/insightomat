import mongoose from "mongoose";

const cache = globalThis;

if (!cache.ankietyMongoose) {
  cache.ankietyMongoose = { conn: null, promise: null };
}

export async function connectDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Brak MONGODB_URI");
  }
  if (cache.ankietyMongoose.conn) return cache.ankietyMongoose.conn;
  if (!cache.ankietyMongoose.promise) {
    cache.ankietyMongoose.promise = mongoose.connect(uri, { bufferCommands: false });
  }
  cache.ankietyMongoose.conn = await cache.ankietyMongoose.promise;
  return cache.ankietyMongoose.conn;
}
