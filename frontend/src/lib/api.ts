import { MentorshipSession, UserProfile } from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

const TOKEN_KEY = "pairdesk_token";
const USER_KEY = "pairdesk_user";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export function setAuth(token: string, user: UserProfile) {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

// Alias for compatibility with src/app/page.tsx
export const saveAuth = setAuth;

export function clearAuth() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { message?: string })?.message || "Request failed");
  }
  return data as T;
}

export async function loginUser(payload: { email: string; password: string }) {
  return request<{ token: string; user: UserProfile }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function registerUser(payload: {
  fullName: string;
  email: string;
  password: string;
  role: "mentor" | "student";
}) {
  return request<{ token: string; user: UserProfile }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

// Alias for compatibility with src/app/page.tsx
export const signupUser = registerUser;

export async function fetchMe() {
  return request<{ user: UserProfile }>("/api/auth/me");
}

export async function createMentorshipSession(payload: {
  title: string;
  language: string;
}) {
  return request<{ session: MentorshipSession }>("/api/sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function joinMentorshipSession(roomCode: string) {
  return request<{ session: MentorshipSession }>("/api/sessions/join", {
    method: "POST",
    body: JSON.stringify({ roomCode }),
  });
}

export async function fetchMySessions() {
  return request<{ sessions: MentorshipSession[] }>("/api/sessions/my");
}

export async function fetchSessionByCode(roomCode: string) {
  return request<{ session: MentorshipSession }>(`/api/sessions/${roomCode}`);
}

export async function endMentorshipSession(roomCode: string) {
  return request<{ session: MentorshipSession }>(`/api/sessions/${roomCode}/end`, {
    method: "PATCH",
  });
}

export interface RunCodeResponse {
  stdout: string;
  stderr: string;
  output: string;
  code: number;
}

export async function runCode(payload: {
  language: string;
  code: string;
  stdin?: string;
}) {
  return request<RunCodeResponse>("/api/run", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}