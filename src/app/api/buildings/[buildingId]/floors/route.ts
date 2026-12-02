import { NextRequest } from "next/server";
import { createFloorSchema } from "@/schemas/floor";
import { connectDB } from "@/server/db/connect";
import { AppError, created, handle, ok } from "@/server/http";
import { createFloor, listFloors } from "@/server/services/floors";

type RouteContext = {
  params: Promise<{ buildingId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId } = await context.params;
  return ok(await listFloors(buildingId));
});

export const POST = handle(async (request: NextRequest, context: RouteContext) => {
  await connectDB();
  const body = await request.json().catch(() => {
    throw new AppError("Invalid JSON body", 400);
  });
  const input = createFloorSchema.parse(body);
  const { buildingId } = await context.params;
  return created(await createFloor(buildingId, input));
});
