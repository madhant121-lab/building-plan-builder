import { connectDB } from "@/server/db/connect";
import { handle, ok } from "@/server/http";

export const GET = handle(async () => {
  await connectDB();
  return ok({ status: "ok", database: "connected" });
});
