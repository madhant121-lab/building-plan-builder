import { NextRequest } from "next/server";
import { updateFloorSchema } from "@/schemas/floor";
import { connectDB } from "@/server/db/connect";
import { AppError, handle, ok } from "@/server/http";
import {
  deleteFloor,
  getFloor,
  updateFloor,
} from "@/server/services/floors";

type RouteContext = {
  params: Promise<{ buildingId: string; floorId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId } = await context.params;
  return ok(await getFloor(buildingId, floorId));
});

export const PATCH = handle(async (request: NextRequest, context: RouteContext) => {
  await connectDB();
  const body = await request.json().catch(() => {
    throw new AppError("Invalid JSON body", 400);
  });
  const input = updateFloorSchema.parse(body);
  const { buildingId, floorId } = await context.params;
  return ok(await updateFloor(buildingId, floorId, input));
});

export const DELETE = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId } = await context.params;
  await deleteFloor(buildingId, floorId);
  return ok({ id: floorId });
});
