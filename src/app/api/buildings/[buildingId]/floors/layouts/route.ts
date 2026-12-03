import { NextRequest } from "next/server";
import { connectDB } from "@/server/db/connect";
import { handle, ok } from "@/server/http";
import { generateCorporateOfficeLayouts } from "@/server/services/office-layouts";

type RouteContext = {
  params: Promise<{ buildingId: string }>;
};

export const POST = handle(async (_request: NextRequest, context: RouteContext) => {
  await connectDB();
  const { buildingId } = await context.params;
  return ok(await generateCorporateOfficeLayouts(buildingId));
});
