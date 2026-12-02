import { NextRequest } from "next/server";
import { restoreFloorVersionSchema } from "@/schemas/floor-element";
import { connectDB } from "@/server/db/connect";
import { AppError, handle, ok } from "@/server/http";
import {
  getFloorVersion,
  restoreFloorVersion,
} from "@/server/services/floor-elements";

type RouteContext = {
  params: Promise<{ buildingId: string; floorId: string; versionId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId, versionId } = await context.params;
  return ok(await getFloorVersion(buildingId, floorId, versionId));
});

export const POST = handle(async (request: NextRequest, context: RouteContext) => {
  await connectDB();
  const body = await request.json().catch(() => {
    throw new AppError("Invalid JSON body", 400);
  });
  const input = restoreFloorVersionSchema.parse(body);
  const { buildingId, floorId, versionId } = await context.params;
  return ok(
    await restoreFloorVersion(
      buildingId,
      floorId,
      versionId,
      input.revision,
    ),
  );
});
