import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { AppError } from "./errors";

export const ok = <T>(data: T, status = 200) =>
  NextResponse.json({ data }, { status });

export const created = <T>(data: T) => ok(data, 201);

export function fail(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", details: error.flatten() },
      { status: 400 },
    );
  }
  if (error instanceof AppError) {
    return NextResponse.json(
      { error: error.message, details: error.details },
      { status: error.status },
    );
  }
  if (error instanceof mongoose.Error.CastError) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }
  console.error(error);
  return NextResponse.json({ error: "Internal server error" }, { status: 500 });
}

/** Wraps a route handler so every route shares the same error handling. */
export function handle<A extends unknown[]>(
  fn: (...args: A) => Promise<NextResponse>,
) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (error) {
      return fail(error);
    }
  };
}
