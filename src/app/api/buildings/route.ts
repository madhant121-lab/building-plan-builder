import { NextRequest } from "next/server";
import { createBuildingSchema } from "@/schemas/building";
import { connectDB } from "@/server/db/connect";
import { AppError, created, handle, ok } from "@/server/http";
import {
  createBuilding,
  listBuildings,
} from "@/server/services/buildings";

export const GET = handle(async () => {
  await connectDB();
  return ok(await listBuildings());
});

export const POST = handle(async (request: NextRequest) => {
  await connectDB();
  const body = await request.json().catch(() => {
    throw new AppError("Invalid JSON body", 400);
  });
  const input = createBuildingSchema.parse(body);
  return created(await createBuilding(input));
});
