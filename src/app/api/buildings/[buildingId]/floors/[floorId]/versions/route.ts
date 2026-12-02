import { NextRequest } from "next/server";
import { connectDB } from "@/server/db/connect";
import { handle, ok } from "@/server/http";
import { listFloorVersions } from "@/server/services/floor-elements";

type RouteContext = {
  params: Promise<{ buildingId: string; floorId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId } = await context.params;
  return ok(await listFloorVersions(buildingId, floorId));
});
