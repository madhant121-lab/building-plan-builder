import { Types } from "mongoose";
import { AppError, notFound } from "@/server/http";
import {
  BuildingModel,
  FloorElementModel,
  FloorModel,
} from "@/server/models";
import { createCorporateOfficeLayout } from "@/features/floors/layouts/corporate-office-layout";
import { replaceFloorElements } from "@/server/services/floor-elements";

export interface GeneratedOfficeFloor {
  id: string;
  name: string;
  elementCount: number;
}

export interface OfficeLayoutGenerationResult {
  createdFloors: GeneratedOfficeFloor[];
  skippedFloors: Array<{ id: string; name: string }>;
}

export async function generateCorporateOfficeLayouts(
  buildingId: string,
): Promise<OfficeLayoutGenerationResult> {
  const building = await BuildingModel.findById(buildingId).exec();
  if (!building) throw notFound("Building");
  if (building.type !== "office") {
    throw new AppError("Professional office layouts require an office building.", 400);
  }

  const floors = await FloorModel.find({ buildingId: building._id })
    .sort({ number: 1 })
    .exec();
  if (floors.length !== 5) {
    throw new AppError(
      "Professional office layouts are available for buildings with five floors.",
      409,
    );
  }

  const counts = await FloorElementModel.aggregate<{
    _id: Types.ObjectId;
    count: number;
  }>([
    {
      $match: {
        buildingId: building._id,
        floorId: { $in: floors.map((floor) => floor._id) },
      },
    },
    { $group: { _id: "$floorId", count: { $sum: 1 } } },
  ]).exec();
  const elementCounts = new Map(
    counts.map((entry) => [entry._id.toString(), entry.count]),
  );
  const result: OfficeLayoutGenerationResult = {
    createdFloors: [],
    skippedFloors: [],
  };

  for (const floor of floors) {
    const floorId = floor._id.toString();
    if ((elementCounts.get(floorId) ?? 0) > 0) {
      result.skippedFloors.push({ id: floorId, name: floor.name });
      continue;
    }

    const elements = createCorporateOfficeLayout(floor).map((element) => ({
      ...element,
      id: new Types.ObjectId().toHexString(),
    }));
    const savedElements = await replaceFloorElements(
      building._id.toString(),
      floorId,
      floor.revision,
      elements,
    );
    result.createdFloors.push({
      id: floorId,
      name: floor.name,
      elementCount: savedElements.length,
    });
  }

  return result;
}
