import { NextRequest } from "next/server";
import { replaceFloorElementsSchema } from "@/schemas/floor-element";
import { connectDB } from "@/server/db/connect";
import { AppError, handle, ok } from "@/server/http";
import {
  getFloorEditorData,
  replaceFloorElements,
} from "@/server/services/floor-elements";

type RouteContext = {
  params: Promise<{ buildingId: string; floorId: string }>;
};

export const GET = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId, floorId } = await context.params;
  return ok(await getFloorEditorData(buildingId, floorId));
});

export const PUT = handle(async (request: NextRequest, context: RouteContext) => {
  await connectDB();
  const body = await request.json().catch(() => {
    throw new AppError("Invalid JSON body", 400);
  });
  const input = replaceFloorElementsSchema.parse(body);
  const { buildingId, floorId } = await context.params;
  const elements = await replaceFloorElements(
    buildingId,
    floorId,
    input.revision,
    input.elements,
  );
  return ok({
    elements,
    revision: input.revision + 1,
  });
});
