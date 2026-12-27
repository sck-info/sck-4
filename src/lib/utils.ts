import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

const STRICT_NUMBER_PATTERN = /^\d+(\.\d+)?$/;

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Strips any characters other than digits and a single decimal point
 * so alphabets and symbols cannot be entered into number fields.
 */
export function sanitizeNumberInput(value: string): string {
  const digitsAndDots = value.replace(/[^0-9.]/g, "").replace(/^\.+/, "");
  const dotIndex = digitsAndDots.indexOf(".");
  if (dotIndex === -1) return digitsAndDots;
  return (
    digitsAndDots.slice(0, dotIndex + 1) +
    digitsAndDots.slice(dotIndex + 1).replace(/\./g, "")
  );
}

/**
 * Checks whether a value is a valid finite non-negative number (integer or decimal).
 */
export function isValidNumberValue(value: unknown): boolean {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0;
  }
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!STRICT_NUMBER_PATTERN.test(trimmed)) return false;
  return Number.isFinite(Number(trimmed));
}

export async function getJsonOrError(res: Response, fallbackError: string): Promise<any> {
  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    try {
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || data.message || fallbackError);
      }
      return data;
    } catch (e: any) {
      if (!res.ok) {
        throw new Error(e.message || fallbackError);
      }
      throw new Error("Failed to parse server response");
    }
  } else {
    if (!res.ok) {
      throw new Error(`HTTP Error ${res.status}: ${res.statusText || fallbackError}`);
    }
    throw new Error("Expected JSON response but received text/html");
  }
}

export const errorMessage = (err: unknown, fallback = "Something went wrong") =>
  err instanceof Error && err.message ? err.message : fallback;
