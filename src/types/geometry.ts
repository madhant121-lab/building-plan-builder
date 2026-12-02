/** A point in real-world millimetres, relative to the floor origin. */
export interface Point {
  x: number;
  y: number;
}

export interface Dimensions {
  lengthMm: number;
  widthMm: number;
  heightMm?: number;
}
