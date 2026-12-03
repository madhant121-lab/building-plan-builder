import { polygonAreaMm2 } from "@/features/buildings/geometry/building-geometry";
import type { HydratedDocument } from "mongoose";
import { AppError, notFound } from "@/server/http";
import {
  BuildingModel,
  DesignVersionModel,
  FloorElementModel,
  FloorModel,
  type FloorDoc,
} from "@/server/models";
import type { CreateFloorInput, UpdateFloorInput } from "@/schemas/floor";
import type { FloorManagementData, FloorSummary } from "@/types/floor";

function toFloorSummary(floor: FloorDoc & { _id: unknown }): FloorSummary {
  const boundary = floor.boundary ?? [];
  return {
    id: String(floor._id),
    buildingId: String(floor.buildingId),
    name: floor.name,
    number: floor.number,
    heightMm: floor.heightMm,
    lengthMm: floor.lengthMm,
    widthMm: floor.widthMm,
    boundary,
    status: floor.status,
    areaMm2:
      polygonAreaMm2(boundary) || floor.lengthMm * floor.widthMm,
    createdAt: floor.createdAt.toISOString(),
    updatedAt: floor.updatedAt.toISOString(),
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function getBuildingOrThrow(buildingId: string) {
  const building = await BuildingModel.findById(buildingId).exec();
  if (!building) throw notFound("Building");
  return building;
}

async function getFloorOrThrow(buildingId: string, floorId: string) {
  await getBuildingOrThrow(buildingId);
  const floor = await FloorModel.findOne({ _id: floorId, buildingId }).exec();
  if (!floor) throw notFound("Floor");
  return floor;
}

async function updateBuildingFromFloors(buildingId: string): Promise<void> {
  const [building, floors] = await Promise.all([
    BuildingModel.findById(buildingId).exec(),
    FloorModel.find({ buildingId }).sort({ number: 1 }).exec(),
  ]);
  if (!building) throw notFound("Building");
  if (floors.length === 0) {
    throw new AppError("A building must have at least one floor.", 409);
  }
  building.floorCount = floors.length;
  building.totalHeightMm = floors.reduce(
    (total, floor) => total + floor.heightMm,
    0,
  );
  building.set({
    floorConfigurations: floors.map((floor) => ({
      name: floor.name,
      number: floor.number,
      heightMm: floor.heightMm,
      lengthMm: floor.lengthMm,
      widthMm: floor.widthMm,
    })),
  });
  await building.save();
}

export async function listFloors(buildingId: string): Promise<FloorManagementData> {
  const building = await getBuildingOrThrow(buildingId);
  const floors = await FloorModel.find({ buildingId }).sort({ number: 1 }).exec();
  const elementCounts = await FloorElementModel.aggregate<{
    _id: unknown;
    count: number;
  }>([
    { $match: { buildingId: building._id } },
    { $group: { _id: "$floorId", count: { $sum: 1 } } },
  ]).exec();
  const elementCountByFloor = new Map(
    elementCounts.map((entry) => [String(entry._id), entry.count]),
  );
  const floorSummaries = floors.map((floor) => ({
    ...toFloorSummary(floor),
    elementCount: elementCountByFloor.get(floor._id.toString()) ?? 0,
  }));
  const existingNumbers = new Set(floorSummaries.map((floor) => floor.number));
  const missingConfigurations = (building.floorConfigurations ?? []).filter(
    (configuration) => !existingNumbers.has(configuration.number),
  );
  return {
    building: {
      id: building._id.toString(),
      name: building.name,
      type: building.type,
      shape: building.shape,
      lengthMm: building.lengthMm,
      widthMm: building.widthMm,
      totalHeightMm: building.totalHeightMm,
      floorCount: building.floorCount,
      unit: building.unit,
      boundary: building.boundary ?? [],
      floorConfigurations: building.floorConfigurations ?? [],
      createdAt: building.createdAt.toISOString(),
      updatedAt: building.updatedAt.toISOString(),
    },
    floors: floorSummaries,
    missingConfigurations,
  };
}

export async function getFloor(
  buildingId: string,
  floorId: string,
): Promise<FloorSummary> {
  const floor = await getFloorOrThrow(buildingId, floorId);
  return toFloorSummary(floor);
}

export async function generateMissingFloors(buildingId: string): Promise<FloorSummary[]> {
  const building = await getBuildingOrThrow(buildingId);
  const existingFloors = await FloorModel.find({ buildingId })
    .select("number")
    .exec();
  const existingNumbers = new Set(existingFloors.map((floor) => floor.number));
  const missing = (building.floorConfigurations ?? []).filter(
    (configuration) => !existingNumbers.has(configuration.number),
  );
  if (missing.length === 0) return [];
  if (existingFloors.length + missing.length > 200) {
    throw new AppError("A building cannot have more than 200 floors.", 400);
  }

  try {
    const createdFloors = await FloorModel.insertMany(
      missing.map((configuration) => ({
        name: configuration.name,
        number: configuration.number,
        heightMm: configuration.heightMm,
        lengthMm: configuration.lengthMm,
        widthMm: configuration.widthMm,
        buildingId: building._id,
        boundary: building.boundary ?? [],
        status: "draft",
      })),
    );
    await updateBuildingFromFloors(buildingId);
    return createdFloors.map(toFloorSummary);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "Floor numbers changed while configured floors were being generated. Refresh and try again.",
        409,
      );
    }
    throw error;
  }
}

export async function createFloor(
  buildingId: string,
  input: CreateFloorInput,
): Promise<FloorSummary> {
  const building = await getBuildingOrThrow(buildingId);
  const floorCount = await FloorModel.countDocuments({ buildingId }).exec();
  if (floorCount >= 200) {
    throw new AppError("A building cannot have more than 200 floors.", 400);
  }
  try {
    const floor = await FloorModel.create({
      ...input,
      buildingId: building._id,
      boundary:
        input.boundary.length > 0 ? input.boundary : building.boundary ?? [],
    });
    await updateBuildingFromFloors(buildingId);
    return toFloorSummary(floor);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "A floor with this number already exists in this building.",
        409,
      );
    }
    throw error;
  }
}

export async function updateFloor(
  buildingId: string,
  floorId: string,
  input: UpdateFloorInput,
): Promise<FloorSummary> {
  const floor = await getFloorOrThrow(buildingId, floorId);
  try {
    const updatedFloor = await FloorModel.findOneAndUpdate(
      { _id: floor._id, buildingId },
      { $set: input, $inc: { revision: 1 } },
      { new: true, runValidators: true },
    ).exec();
    if (!updatedFloor) throw notFound("Floor");
    await updateBuildingFromFloors(buildingId);
    return toFloorSummary(updatedFloor);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "A floor with this number already exists in this building.",
        409,
      );
    }
    throw error;
  }
}

export async function duplicateFloor(
  buildingId: string,
  floorId: string,
): Promise<FloorSummary> {
  const [building, sourceFloor] = await Promise.all([
    getBuildingOrThrow(buildingId),
    getFloorOrThrow(buildingId, floorId),
  ]);
  const existingFloors = await FloorModel.find({ buildingId })
    .select("number")
    .exec();
  if (existingFloors.length >= 200) {
    throw new AppError("A building cannot have more than 200 floors.", 400);
  }
  const existingNumbers = new Set(
    existingFloors.map((floor) => floor.number),
  );
  let number = 1;
  while (existingNumbers.has(number) && number <= 10_000) {
    number += 1;
  }
  if (number > 10_000) {
    throw new AppError("No available floor numbers remain.", 409);
  }
  const elements = await FloorElementModel.find({
    buildingId,
    floorId: sourceFloor._id,
  }).exec();
  let duplicate: HydratedDocument<FloorDoc> | null = null;
  try {
    const duplicatedFloor = await FloorModel.create({
      buildingId: building._id,
      name: `Copy of ${sourceFloor.name}`.slice(0, 80),
      number,
      heightMm: sourceFloor.heightMm,
      lengthMm: sourceFloor.lengthMm,
      widthMm: sourceFloor.widthMm,
      boundary: sourceFloor.boundary,
      status: sourceFloor.status,
    });
    duplicate = duplicatedFloor;
    if (elements.length > 0) {
      await FloorElementModel.insertMany(
        elements.map((element) => ({
          buildingId: building._id,
          floorId: duplicatedFloor._id,
          type: element.type,
          name: element.name,
          geometry: element.geometry,
          dimensions: element.dimensions,
          position: element.position,
          rotation: element.rotation,
          properties: element.properties,
        })),
      );
    }
    await updateBuildingFromFloors(buildingId);
    return toFloorSummary(duplicatedFloor);
  } catch (error) {
    if (duplicate) {
      await Promise.all([
        FloorElementModel.deleteMany({ floorId: duplicate._id }).exec(),
        FloorModel.deleteOne({ _id: duplicate._id, buildingId }).exec(),
      ]);
    }
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "A floor with this number already exists in this building. Refresh and try again.",
        409,
      );
    }
    throw error;
  }
}

export async function deleteFloor(
  buildingId: string,
  floorId: string,
): Promise<void> {
  const floor = await getFloorOrThrow(buildingId, floorId);
  const floorCount = await FloorModel.countDocuments({ buildingId }).exec();
  if (floorCount <= 1) {
    throw new AppError("A building must have at least one floor.", 409);
  }

  await Promise.all([
    DesignVersionModel.deleteMany({
      buildingId,
      floorId: floor._id,
    }).exec(),
    FloorElementModel.deleteMany({
      buildingId,
      floorId: floor._id,
    }).exec(),
  ]);
  await FloorModel.deleteOne({ _id: floor._id, buildingId }).exec();
  await updateBuildingFromFloors(buildingId);
}
