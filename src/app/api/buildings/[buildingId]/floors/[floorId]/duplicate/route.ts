import { NextRequest } from "next/server";
import { connectDB } from "@/server/db/connect";
import { created, handle } from "@/server/http";
import { duplicateFloor } from "@/server/services/floors";

type RouteContext = {
  params: Promise<{ buildingId: string; floorId: string }>;
};

export const POST = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId } = await context.params;
  return created(await duplicateFloor(buildingId, floorId));
});
