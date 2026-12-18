/**
 * Fetch JSON from the backend API and raise a readable Error on non-2xx or non-JSON responses.
 */
export async function apiFetchJson(url, options) {
  const res = await fetch(url, options);
  const contentType = res.headers.get("content-type") || "";
  let data = null;

  if (contentType.includes("application/json")) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else {
    const text = await res.text().catch(() => "");
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { detail: text };
      }
    }
  }

  if (!res.ok) {
    const message =
      data?.detail ||
      data?.message ||
      `Request failed (${res.status} ${res.statusText || "Error"})`;
    throw new Error(message);
  }

  if (data === null) {
    throw new Error(`Unexpected empty or non-JSON response from ${url}`);
  }

  return data;
}
