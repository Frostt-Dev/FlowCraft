import mongoose from "mongoose";

const DEFAULT_MONGODB_URI = "mongodb://127.0.0.1:27017/n8n_clone";

let isConnected = false;

/** Connect the server process to MongoDB using Mongoose. */
export async function connectDB(): Promise<void> {
  if (isConnected || mongoose.connection.readyState === 1) {
    isConnected = true;
    return;
  }

  const uri = process.env.MONGODB_URI || DEFAULT_MONGODB_URI;
  await mongoose.connect(uri);
  isConnected = true;
  console.log("Connected to MongoDB");
}
