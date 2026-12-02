import type { HydratedDocument } from "mongoose";
import { AppError, notFound } from "@/server/http";
import {
  BuildingModel,
  DesignVersionModel,
  FloorElementModel,
  FloorModel,
  type BuildingDoc,
} from "@/server/models";
import type {
  CreateBuildingInput,
  UpdateBuildingInput,
} from "@/schemas/building";
import type { BuildingSummary } from "@/types/building";
import {
  createPresetBoundary,
  defaultFloorConfigurations,
  scaleBoundary,
} from "@/features/buildings/geometry/building-geometry";
import { createBuildingSchema } from "@/schemas/building";

function toBuildingSummary(
  building: HydratedDocument<BuildingDoc>,
): BuildingSummary {
  return {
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
  };
}

function getDefaultBoundary(
  shape: BuildingDoc["shape"],
  lengthMm: number,
  widthMm: number,
) {
  return shape === "custom"
    ? []
    : createPresetBoundary(shape, lengthMm, widthMm);
}

export async function getBuilding(id: string): Promise<BuildingSummary> {
  const building = await BuildingModel.findById(id).exec();
  if (!building) throw notFound("Building");
  return toBuildingSummary(building);
}

export async function listBuildings(): Promise<BuildingSummary[]> {
  const buildings = await BuildingModel.find().sort({ updatedAt: -1 }).exec();
  return buildings.map(toBuildingSummary);
}

export async function createBuilding(
  input: CreateBuildingInput,
): Promise<BuildingSummary> {
  const boundary =
    input.boundary.length > 0
      ? input.boundary
      : getDefaultBoundary(
          input.shape,
          input.lengthMm,
          input.shape === "square" ? input.lengthMm : input.widthMm,
        );
  const widthMm =
    input.shape === "square" ? input.lengthMm : input.widthMm;
  const floorConfigurations =
    input.floorConfigurations && input.floorConfigurations.length > 0
      ? input.floorConfigurations
      : defaultFloorConfigurations(
          input.floorCount,
          input.totalHeightMm,
          input.lengthMm,
          widthMm,
        );
  const building = await BuildingModel.create({
    ...input,
    widthMm,
    boundary,
    floorConfigurations,
  });
  if (floorConfigurations.length > 0) {
    await FloorModel.insertMany(
      floorConfigurations.map((floor) => ({
        ...floor,
        buildingId: building._id,
        boundary,
        status: "draft",
      })),
    );
  }
  return toBuildingSummary(building);
}

export async function updateBuilding(
  id: string,
  input: UpdateBuildingInput,
): Promise<BuildingSummary> {
  const building = await BuildingModel.findById(id).exec();
  if (!building) throw notFound("Building");

  const next = {
    name: input.name ?? building.name,
    type: input.type ?? building.type,
    shape: input.shape ?? building.shape,
    lengthMm: input.lengthMm ?? building.lengthMm,
    widthMm:
      (input.shape ?? building.shape) === "square"
        ? input.lengthMm ?? building.lengthMm
        : input.widthMm ?? building.widthMm,
    totalHeightMm: input.totalHeightMm ?? building.totalHeightMm,
    floorCount: input.floorCount ?? building.floorCount,
    unit: input.unit ?? building.unit,
  };

  const shapeChanged = next.shape !== building.shape;
  const dimensionsChanged =
    next.lengthMm !== building.lengthMm || next.widthMm !== building.widthMm;
  let boundary = input.boundary ?? building.boundary;
  if (input.boundary === undefined && (shapeChanged || dimensionsChanged)) {
    boundary =
      next.shape === "custom"
        ? scaleBoundary(
            building.boundary.length > 0
              ? building.boundary
              : createPresetBoundary(
                  "rectangle",
                  building.lengthMm,
                  building.widthMm,
                ),
            next.lengthMm,
            next.widthMm,
          )
        : getDefaultBoundary(next.shape, next.lengthMm, next.widthMm);
  }

  let floorConfigurations =
    input.floorConfigurations ?? building.floorConfigurations ?? [];
  if (
    input.floorConfigurations === undefined &&
    floorConfigurations.length !== next.floorCount
  ) {
    const retainedFloors = floorConfigurations.slice(0, next.floorCount);
    const additionalFloorCount = next.floorCount - retainedFloors.length;
    floorConfigurations = [
      ...retainedFloors,
      ...defaultFloorConfigurations(
        additionalFloorCount,
        next.totalHeightMm / next.floorCount,
        next.lengthMm,
        next.widthMm,
      ).map((floor, index) => ({
        ...floor,
        number: retainedFloors.length + index + 1,
        name: `Floor ${retainedFloors.length + index + 1}`,
      })),
    ];
  }

  const validated = createBuildingSchema.parse({
    ...next,
    boundary,
    floorConfigurations,
  });

  const existingFloors = await FloorModel.find({
    buildingId: building._id,
  }).exec();
  const previousConfigurations = building.floorConfigurations ?? [];
  const changedConfigurations = validated.floorConfigurations ?? [];
  const mappedFloors = changedConfigurations
    .map((configuration, index) => {
      const previousConfiguration = previousConfigurations[index];
      const floor = previousConfiguration
        ? existingFloors.find(
            (existingFloor) =>
              existingFloor.number === previousConfiguration.number,
          )
        : existingFloors.find(
            (existingFloor) => existingFloor.number === configuration.number,
          );
      return floor ? { floor, configuration } : undefined;
    })
    .filter(
      (
        entry,
      ): entry is NonNullable<typeof entry> => entry !== undefined,
    );
  const mappedFloorIds = new Set(
    mappedFloors.map((entry) => entry.floor._id.toString()),
  );
  const reservedNumbers = new Set(
    existingFloors
      .filter((floor) => !mappedFloorIds.has(floor._id.toString()))
      .map((floor) => floor.number),
  );
  if (changedConfigurations.some((floor) => reservedNumbers.has(floor.number))) {
    throw new AppError(
      "A configured floor number is already used by an existing floor. Change the number in floor management first.",
      409,
    );
  }

  building.set({
    ...validated,
  });
  await building.save();

  if (mappedFloors.length > 0) {
    const temporaryNumberStart =
      Math.max(
        0,
        ...existingFloors.map((floor) => floor.number),
        ...changedConfigurations.map((floor) => floor.number),
      ) + mappedFloors.length + 1;
    for (const [index, entry] of mappedFloors.entries()) {
      await FloorModel.updateOne(
        { _id: entry.floor._id, buildingId: building._id },
        { $set: { number: temporaryNumberStart + index } },
      ).exec();
    }
    for (const entry of mappedFloors) {
      await FloorModel.updateOne(
        { _id: entry.floor._id, buildingId: building._id },
        {
          $set: {
            ...entry.configuration,
            boundary,
          },
        },
      ).exec();
    }
  }
  return toBuildingSummary(building);
}

export async function deleteBuilding(id: string): Promise<void> {
  const building = await BuildingModel.findById(id).select("_id").exec();
  if (!building) throw notFound("Building");

  await Promise.all([
    DesignVersionModel.deleteMany({ buildingId: building._id }).exec(),
    FloorElementModel.deleteMany({ buildingId: building._id }).exec(),
    FloorModel.deleteMany({ buildingId: building._id }).exec(),
  ]);
  await BuildingModel.deleteOne({ _id: building._id }).exec();
}
