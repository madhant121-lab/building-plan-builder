import { Types } from "mongoose";
import { AppError, notFound } from "@/server/http";
import {
  BuildingModel,
  DesignVersionModel,
  FloorElementModel,
  FloorModel,
  type FloorElementDoc,
} from "@/server/models";
import {
  replaceFloorElementsSchema,
  type FloorElementInput,
} from "@/schemas/floor-element";
import { getFloor } from "@/server/services/floors";
import type { EditorElement, FloorEditorData } from "@/types/editor";

function toEditorElement(
  element: FloorElementDoc & { _id: unknown },
): EditorElement {
  const dimensions = element.dimensions;
  const properties =
    typeof element.properties === "object" &&
    element.properties !== null &&
    !Array.isArray(element.properties)
      ? Object.fromEntries(Object.entries(element.properties))
      : {};

  return {
    id: String(element._id),
    type: element.type,
    name: element.name ?? "",
    geometry: (element.geometry ?? []).map(({ x, y }) => ({ x, y })),
    dimensions: {
      lengthMm: dimensions?.lengthMm ?? 1000,
      widthMm: dimensions?.widthMm ?? 1000,
      ...(typeof dimensions?.heightMm === "number"
        ? { heightMm: dimensions.heightMm }
        : {}),
    },
    position: { x: element.position.x, y: element.position.y },
    rotation: element.rotation ?? 0,
    properties,
  };
}

async function getBuildingAndFloor(buildingId: string, floorId: string) {
  const [building, floorSummary] = await Promise.all([
    BuildingModel.findById(buildingId).exec(),
    getFloor(buildingId, floorId),
  ]);
  if (!building) throw notFound("Building");
  const floor = await FloorModel.findOne({
    _id: floorSummary.id,
    buildingId: building._id,
  }).exec();
  if (!floor) throw notFound("Floor");
  return { building, floor, floorSummary };
}

export async function getFloorEditorData(
  buildingId: string,
  floorId: string,
): Promise<FloorEditorData> {
  const [{ building, floor, floorSummary }, elements] = await Promise.all([
    getBuildingAndFloor(buildingId, floorId),
    FloorElementModel.find({ buildingId, floorId }).sort({ _id: 1 }).exec(),
  ]);
  return {
    revision: floor.revision,
    building: {
      id: building._id.toString(),
      name: building.name,
      unit: building.unit,
    },
    floor: floorSummary,
    elements: elements.map(toEditorElement),
  };
}

export async function replaceFloorElements(
  buildingId: string,
  floorId: string,
  revision: number,
  elements: FloorElementInput[],
): Promise<EditorElement[]> {
  const { building, floor } = await getBuildingAndFloor(buildingId, floorId);
  const elementIds = elements.map((element) => new Types.ObjectId(element.id));

  if (elementIds.length > 0) {
    const conflictingElement = await FloorElementModel.findOne({
      _id: { $in: elementIds },
      $or: [
        { buildingId: { $ne: building._id } },
        { floorId: { $ne: floor._id } },
      ],
    })
      .select("_id")
      .exec();
    if (conflictingElement) {
      throw new AppError("An element ID belongs to another floor.", 409);
    }
  }

  const updatedFloor = await FloorModel.findOneAndUpdate(
    {
      _id: floor._id,
      buildingId: building._id,
      ...(revision === 0
        ? { $or: [{ revision: 0 }, { revision: { $exists: false } }] }
        : { revision }),
    },
    { $inc: { revision: 1 }, $set: { updatedAt: new Date() } },
    { new: true, runValidators: true },
  ).exec();
  if (!updatedFloor) {
    throw new AppError(
      "This floor was changed in another session. Reload the latest version before saving.",
      409,
    );
  }

  await Promise.all(
    elements.map(async (element, index) => {
      const elementId = elementIds[index];
      if (!elementId) throw new AppError("Invalid element ID.", 400);
      const fields = {
        type: element.type,
        name: element.name,
        geometry: element.geometry,
        dimensions: element.dimensions,
        position: element.position,
        rotation: element.rotation,
        properties: element.properties,
      };
      const existing = await FloorElementModel.findOne({
        _id: elementId,
        buildingId: building._id,
        floorId: floor._id,
      }).exec();
      if (existing) {
        existing.set(fields);
        await existing.save();
        return;
      }
      await FloorElementModel.create({
        _id: elementId,
        ...fields,
        buildingId: building._id,
        floorId: floor._id,
      });
    }),
  );

  await FloorElementModel.deleteMany({
    buildingId: building._id,
    floorId: floor._id,
    ...(elementIds.length > 0 ? { _id: { $nin: elementIds } } : {}),
  }).exec();

  const savedElements = await FloorElementModel.find({
    buildingId: building._id,
    floorId: floor._id,
  })
    .sort({ _id: 1 })
    .exec();
  const snapshot = savedElements.map(toEditorElement);
  await DesignVersionModel.create({
    buildingId: building._id,
    floorId: floor._id,
    versionNumber: updatedFloor.revision,
    snapshot,
    modifiedBy: "anonymous",
  });
  return snapshot;
}

export interface FloorVersionSummary {
  id: string;
  versionNumber: number;
  modifiedAt: string;
  modifiedBy: string;
  elementCount: number;
}

function toVersionSummary(version: {
  _id: unknown;
  versionNumber: number;
  createdAt: Date;
  modifiedBy: string;
  snapshot: unknown[];
}): FloorVersionSummary {
  return {
    id: String(version._id),
    versionNumber: version.versionNumber,
    modifiedAt: version.createdAt.toISOString(),
    modifiedBy: version.modifiedBy,
    elementCount: version.snapshot.length,
  };
}

export async function listFloorVersions(buildingId: string, floorId: string) {
  const { building, floor } = await getBuildingAndFloor(buildingId, floorId);
  const versions = await DesignVersionModel.find({
    buildingId: building._id,
    floorId: floor._id,
  })
    .sort({ versionNumber: -1 })
    .limit(100)
    .exec();
  return versions.map(toVersionSummary);
}

export async function getFloorVersion(
  buildingId: string,
  floorId: string,
  versionId: string,
) {
  const { building, floor } = await getBuildingAndFloor(buildingId, floorId);
  const version = await DesignVersionModel.findOne({
    _id: versionId,
    buildingId: building._id,
    floorId: floor._id,
  }).exec();
  if (!version) throw notFound("Design version");
  return { ...toVersionSummary(version), snapshot: version.snapshot };
}

export async function restoreFloorVersion(
  buildingId: string,
  floorId: string,
  versionId: string,
  revision: number,
): Promise<{ elements: EditorElement[]; revision: number }> {
  const version = await getFloorVersion(buildingId, floorId, versionId);
  const parsed = replaceFloorElementsSchema.parse({
    revision,
    elements: version.snapshot,
  });
  const elements = await replaceFloorElements(
    buildingId,
    floorId,
    parsed.revision,
    parsed.elements,
  );
  const floor = await FloorModel.findOne({ _id: floorId, buildingId })
    .select("revision")
    .exec();
  if (!floor) throw notFound("Floor");
  return { elements, revision: floor.revision };
}
