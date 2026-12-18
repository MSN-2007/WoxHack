const DEFAULT_API_BASE = "http://127.0.0.1:8000";

export const API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, "") ||
  DEFAULT_API_BASE;

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });

    if (!res.ok) {
      let detail = `Request failed (${res.status})`;
      try {
        const body = await res.json();
        if (typeof body?.detail === "string") {
          detail = body.detail;
        } else if (Array.isArray(body?.detail)) {
          detail = body.detail
            .map((e: { msg?: string; loc?: string[] }) =>
              e.loc ? `${e.loc.join(".")}: ${e.msg}` : e.msg
            )
            .join("; ");
        }
      } catch {
        // Non-JSON error body fallback
      }
      throw new ApiError(res.status, detail);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(408, "Request timed out while contacting the HeatAfter backend.");
    }
    throw new ApiError(
      0,
      "Unable to reach HeatAfter backend API. Verify the FastAPI server is running."
    );
  } finally {
    window.clearTimeout(timer);
  }
}
