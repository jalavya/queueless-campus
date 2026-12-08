import { NextResponse } from "next/server";
import { ZodError } from "zod";

export interface ApiSuccess<T> {
  ok: true;
  data: T;
}

export interface ApiFailure {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function apiSuccess<T>(data: T, status = 200, headers?: HeadersInit) {
  return NextResponse.json<ApiSuccess<T>>({ ok: true, data }, { status, headers });
}

export function apiError(
  code: string,
  message: string,
  status = 400,
  details?: unknown,
  headers?: HeadersInit
) {
  return NextResponse.json<ApiFailure>(
    {
      ok: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status, headers }
  );
}

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function handleRouteError(error: unknown) {
  if (error instanceof AppError) {
    return apiError(error.code, error.message, error.status, error.details);
  }

  if (error instanceof ZodError) {
    return apiError(
      "VALIDATION_ERROR",
      error.issues[0]?.message ?? "Invalid request payload",
      400,
      error.flatten()
    );
  }

  if (error && typeof error === "object" && "message" in error) {
    const pgError = error as { code?: string; message: string };
    if (pgError.code === "23505") {
      return apiError("DUPLICATE_CONFLICT", pgError.message, 409);
    }
    if (pgError.code === "42501") {
      return apiError("FORBIDDEN", pgError.message, 403);
    }
    if (pgError.code === "P0002") {
      return apiError("NOT_FOUND", pgError.message, 404);
    }
    if (pgError.code === "P0001") {
      return apiError("RULE_VIOLATION", pgError.message, 400);
    }
    return apiError("INTERNAL_ERROR", pgError.message, 500);
  }

  return apiError("INTERNAL_ERROR", "An unexpected error occurred", 500);
}
