export const ELEMENT_TYPES = [
  "room",
  "rectangle",
  "wall",
  "door",
  "window",
  "column",
  "staircase",
  "elevator",
  "text",
  "dimension",
] as const;
export type ElementType = (typeof ELEMENT_TYPES)[number];

export const ROOM_TYPES = [
  "office",
  "cabin",
  "open_workspace",
  "meeting_room",
  "conference_room",
  "reception",
  "waiting_area",
  "manager_room",
  "restroom",
  "kitchen",
  "cafeteria",
  "server_room",
  "storage",
  "corridor",
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
