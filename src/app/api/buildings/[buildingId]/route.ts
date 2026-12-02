import { NextRequest } from "next/server";
import { updateBuildingSchema } from "@/schemas/building";
import { connectDB } from "@/server/db/connect";
import { AppError, handle, ok } from "@/server/http";
import {
  deleteBuilding,
  getBuilding,
  updateBuilding,
} from "@/server/services/buildings";

type RouteContext = {
  params: Promise<{ buildingId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId } = await context.params;
  return ok(await getBuilding(buildingId));
});

export const PATCH = handle(
  async (request: NextRequest, context: RouteContext) => {
    await connectDB();
    const body = await request.json().catch(() => {
      throw new AppError("Invalid JSON body", 400);
    });
    const input = updateBuildingSchema.parse(body);
    const { buildingId } = await context.params;
    return ok(await updateBuilding(buildingId, input));
  },
);

export const DELETE = handle(
  async (_request: NextRequest, context: RouteContext) => {
    await connectDB();
    const { buildingId } = await context.params;
    await deleteBuilding(buildingId);
    return ok({ id: buildingId });
  },
);
