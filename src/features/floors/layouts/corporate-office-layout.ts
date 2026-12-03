import type { RoomType } from "@/constants";
import type { EditorElement } from "@/types/editor";

type OfficeFloor = {
  number: number;
  lengthMm: number;
  widthMm: number;
};

type LayoutElement = Omit<EditorElement, "id">;

type RoomSpec = {
  name: string;
  roomType: RoomType;
};

type WingSpec = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  rooms: RoomSpec[];
};

const FLOOR_WINGS: Record<number, WingSpec[]> = {
  1: [
    {
      left: 0.04, top: 0.04, right: 0.397, bottom: 0.435,
      rooms: [
        { name: "Visitor Conference Room", roomType: "conference_room" },
        { name: "Client Meeting Room", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.603, top: 0.04, right: 0.96, bottom: 0.435,
      rooms: [
        { name: "Security & Building Operations", roomType: "office" },
        { name: "Interview Suite", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.04, top: 0.565, right: 0.397, bottom: 0.96,
      rooms: [
        { name: "Reception & Welcome", roomType: "reception" },
        { name: "Visitor Waiting Lounge", roomType: "waiting_area" },
      ],
    },
    {
      left: 0.603, top: 0.565, right: 0.96, bottom: 0.96,
      rooms: [
        { name: "Administration Office", roomType: "office" },
        { name: "Mail & Print Room", roomType: "storage" },
      ],
    },
  ],
  2: [
    {
      left: 0.04, top: 0.04, right: 0.397, bottom: 0.435,
      rooms: [
        { name: "Collaboration Hub", roomType: "meeting_room" },
        { name: "Project Room", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.603, top: 0.04, right: 0.96, bottom: 0.435,
      rooms: [
        { name: "Focus Studio", roomType: "office" },
        { name: "Team Meeting Room", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.04, top: 0.565, right: 0.397, bottom: 0.96,
      rooms: [
        { name: "Open Workspace · West", roomType: "open_workspace" },
      ],
    },
    {
      left: 0.603, top: 0.565, right: 0.96, bottom: 0.96,
      rooms: [
        { name: "Open Workspace · East", roomType: "open_workspace" },
        { name: "Print & Supplies", roomType: "storage" },
      ],
    },
  ],
  3: [
    {
      left: 0.04, top: 0.04, right: 0.397, bottom: 0.435,
      rooms: [
        { name: "Engineering", roomType: "open_workspace" },
        { name: "Product & Design", roomType: "office" },
      ],
    },
    {
      left: 0.603, top: 0.04, right: 0.96, bottom: 0.435,
      rooms: [
        { name: "Finance & Legal", roomType: "office" },
        { name: "Focus Rooms", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.04, top: 0.565, right: 0.397, bottom: 0.96,
      rooms: [
        { name: "People & Culture", roomType: "office" },
        { name: "Operations Team", roomType: "open_workspace" },
      ],
    },
    {
      left: 0.603, top: 0.565, right: 0.96, bottom: 0.96,
      rooms: [
        { name: "Client Success", roomType: "open_workspace" },
        { name: "Records & Storage", roomType: "storage" },
      ],
    },
  ],
  4: [
    {
      left: 0.04, top: 0.04, right: 0.397, bottom: 0.435,
      rooms: [
        { name: "Boardroom", roomType: "conference_room" },
      ],
    },
    {
      left: 0.603, top: 0.04, right: 0.96, bottom: 0.435,
      rooms: [
        { name: "Chief Executive Office", roomType: "manager_room" },
        { name: "Chief Finance Office", roomType: "manager_room" },
      ],
    },
    {
      left: 0.04, top: 0.565, right: 0.397, bottom: 0.96,
      rooms: [
        { name: "Executive Assistant Suite", roomType: "office" },
        { name: "Leadership Meeting Room", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.603, top: 0.565, right: 0.96, bottom: 0.96,
      rooms: [
        { name: "Strategy & Planning", roomType: "office" },
        { name: "Executive Lounge", roomType: "waiting_area" },
      ],
    },
  ],
  5: [
    {
      left: 0.04, top: 0.04, right: 0.397, bottom: 0.435,
      rooms: [
        { name: "Staff Training Room", roomType: "conference_room" },
        { name: "Learning Workshop", roomType: "meeting_room" },
      ],
    },
    {
      left: 0.603, top: 0.04, right: 0.96, bottom: 0.435,
      rooms: [
        { name: "Cafeteria & Dining", roomType: "cafeteria" },
        { name: "Staff Kitchen", roomType: "kitchen" },
      ],
    },
    {
      left: 0.04, top: 0.565, right: 0.397, bottom: 0.96,
      rooms: [
        { name: "Wellness & Quiet Room", roomType: "office" },
        { name: "First Aid Room", roomType: "office" },
      ],
    },
    {
      left: 0.603, top: 0.565, right: 0.96, bottom: 0.96,
      rooms: [
        { name: "Staff Breakout Lounge", roomType: "waiting_area" },
        { name: "Event & Overflow Space", roomType: "open_workspace" },
      ],
    },
  ],
};

function roundedMm(value: number): number {
  return Math.round(value);
}

function createRoom(
  floor: OfficeFloor,
  spec: RoomSpec,
  left: number,
  top: number,
  right: number,
  bottom: number,
): LayoutElement {
  const x = roundedMm(left * floor.lengthMm);
  const y = roundedMm(top * floor.widthMm);
  const lengthMm = roundedMm((right - left) * floor.lengthMm);
  const widthMm = roundedMm((bottom - top) * floor.widthMm);

  return {
    type: "room",
    name: spec.name,
    geometry: [
      { x: 0, y: 0 },
      { x: lengthMm, y: 0 },
      { x: lengthMm, y: widthMm },
      { x: 0, y: widthMm },
    ],
    dimensions: { lengthMm, widthMm },
    position: { x, y },
    rotation: 0,
    properties: { roomType: spec.roomType },
  };
}

function createCoreElement(
  floor: OfficeFloor,
  type: "elevator" | "staircase",
  name: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
): LayoutElement {
  const lengthMm = roundedMm((right - left) * floor.lengthMm);
  const widthMm = roundedMm((bottom - top) * floor.widthMm);

  return {
    type,
    name,
    geometry: [],
    dimensions: { lengthMm, widthMm },
    position: {
      x: roundedMm(left * floor.lengthMm),
      y: roundedMm(top * floor.widthMm),
    },
    rotation: 0,
    properties: type === "staircase" ? { risers: 16 } : {},
  };
}

export function createCorporateOfficeLayout(
  floor: OfficeFloor,
): LayoutElement[] {
  const wings = FLOOR_WINGS[floor.number] ?? FLOOR_WINGS[3]!;
  const elements: LayoutElement[] = [];

  for (const wing of wings) {
    const gap = 0.006;
    const middle = (wing.left + wing.right) / 2;
    const roomCount = wing.rooms.length;

    if (roomCount === 1) {
      elements.push(
        createRoom(
          floor,
          wing.rooms[0]!,
          wing.left,
          wing.top,
          wing.right,
          wing.bottom,
        ),
      );
      continue;
    }

    elements.push(
      createRoom(
        floor,
        wing.rooms[0]!,
        wing.left,
        wing.top,
        middle - gap / 2,
        wing.bottom,
      ),
      createRoom(
        floor,
        wing.rooms[1]!,
        middle + gap / 2,
        wing.top,
        wing.right,
        wing.bottom,
      ),
    );
  }

  elements.push(
    createRoom(
      floor,
      { name: "Main Corridor", roomType: "corridor" },
      0.04,
      0.46,
      0.96,
      0.54,
    ),
    createRoom(
      floor,
      { name: "Accessible Restroom · West", roomType: "restroom" },
      0.414,
      0.565,
      0.493,
      0.735,
    ),
    createRoom(
      floor,
      { name: "Accessible Restroom · East", roomType: "restroom" },
      0.507,
      0.565,
      0.586,
      0.735,
    ),
    createRoom(
      floor,
      { name: "Janitor & Building Services", roomType: "storage" },
      0.414,
      0.755,
      0.493,
      0.96,
    ),
    createRoom(
      floor,
      { name: "IT & Communications", roomType: "server_room" },
      0.507,
      0.755,
      0.586,
      0.96,
    ),
    createCoreElement(floor, "elevator", "Elevator 1", 0.414, 0.06, 0.493, 0.20),
    createCoreElement(floor, "elevator", "Elevator 2", 0.507, 0.06, 0.586, 0.20),
    createCoreElement(floor, "staircase", "Fire Stair", 0.414, 0.225, 0.493, 0.435),
  );

  return elements;
}
