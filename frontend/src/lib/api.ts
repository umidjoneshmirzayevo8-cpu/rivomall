export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
  (typeof window !== "undefined" && window.location.port !== "3000"
    ? "/api/v1"
    : "http://127.0.0.1:8000/api/v1");

const ACCESS_KEY = "rivomall_access_token";
const REFRESH_KEY = "rivomall_refresh_token";

export class ApiClientError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(REFRESH_KEY);
}

export function setAuthTokens(access: string, refresh: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACCESS_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearAuthTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refresh = getRefreshToken();
  if (!refresh) return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh/`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh }),
        });
        if (!res.ok) {
          clearAuthTokens();
          return null;
        }
        const data = await res.json();
        const newAccess = data.access;
        const newRefresh = data.refresh || refresh;
        setAuthTokens(newAccess, newRefresh);
        return newAccess;
      } catch {
        clearAuthTokens();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  auth?: boolean;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const { body, auth = true, headers = {}, ...rest } = options;
  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  const buildHeaders = (token: string | null): Record<string, string> => {
    const merged: Record<string, string> = {
      ...(headers as Record<string, string>),
    };
    if (!isFormData && body !== undefined && !merged["Content-Type"]) {
      merged["Content-Type"] = "application/json";
    }
    if (auth && token) {
      merged["Authorization"] = `Bearer ${token}`;
    }
    return merged;
  };

  const token = auth ? getAccessToken() : null;
  const url = `${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

  let res = await fetch(url, {
    ...rest,
    headers: buildHeaders(token),
    body:
      body === undefined
        ? undefined
        : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
  });

  if (res.status === 401 && auth && getRefreshToken()) {
    const freshToken = await refreshAccessToken();
    if (freshToken) {
      res = await fetch(url, {
        ...rest,
        headers: buildHeaders(freshToken),
        body:
          body === undefined
            ? undefined
            : isFormData
              ? (body as FormData)
              : JSON.stringify(body),
      });
    }
  }

  if (res.status === 204) {
    return {} as T;
  }

  let data: Record<string, unknown> = {};
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await res.json();
  }

  if (!res.ok) {
    let msg = `So‘rovda xatolik (${res.status})`;
    if (
      data?.error &&
      typeof data.error === "object" &&
      "message" in data.error
    ) {
      msg = String((data.error as Record<string, unknown>).message);
    } else if (data?.detail) {
      msg = String(data.detail);
    }
    throw new ApiClientError(res.status, msg, data);
  }

  return data as T;
}
