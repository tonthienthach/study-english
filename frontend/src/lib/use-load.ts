"use client";

import { useEffect, useState } from "react";
import { ApiError } from "./api";

export const errorMessage = (e: unknown) =>
  e instanceof ApiError ? e.message : "Có lỗi xảy ra, thử lại sau.";

/** Loads once on mount. `load` must be a stable, module-level function. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    load().then(
      (value) => !cancelled && setData(value),
      (e) => !cancelled && setError(errorMessage(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [load]);

  return { data, error };
}
