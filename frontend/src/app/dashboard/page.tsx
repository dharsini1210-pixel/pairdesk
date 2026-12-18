"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Code2,
  Copy,
  Link2,
  LogOut,
  Plus,
  Timer,
  Users,
} from "lucide-react";
import {
  clearAuth,
  createMentorshipSession,
  fetchMe,
  fetchMySessions,
  getStoredUser,
  getToken,
  joinMentorshipSession,
} from "@/lib/api";
import { MentorshipSession, UserProfile } from "@/lib/types";

const LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

type ExtendedSession = MentorshipSession & {
  startedAt?: string;
  endedAt?: string;
  durationSeconds?: number;
};

function formatDate(iso?: string) {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Today";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatStartTime(iso?: string) {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatDuration(session: ExtendedSession, nowMs: number) {
  const startRaw = session.startedAt || session.createdAt;
  if (!startRaw) return "0s";
  const startMs = new Date(startRaw).getTime();
  if (Number.isNaN(startMs)) return "0s";

  let totalSec = 0;

  if (typeof session.durationSeconds === "number" && session.durationSeconds >= 0) {
    totalSec = session.durationSeconds;
  } else if (session.status === "ended") {
    const endMs = session.endedAt ? new Date(session.endedAt).getTime() : startMs;
    totalSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  } else if (nowMs > 0) {
    totalSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  }

  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessions, setSessions] = useState<ExtendedSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nowMs, setNowMs] = useState(0);

  const [title, setTitle] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [creating, setCreating] = useState(false);

  const [roomCode, setRoomCode] = useState("");
  const [joining, setJoining] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadData = useCallback(async () => {
    try {
      const meRes = await fetchMe();
      setUser(meRes.user);
      const listRes = await fetchMySessions();
      setSessions((listRes.sessions as ExtendedSession[]) || []);
    } catch {
      clearAuth();
      router.replace("/");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();
    if (!token || !stored) {
      router.replace("/");
      return;
    }
    setUser(stored);
    loadData();
  }, [router, loadData]);

  const handleLogout = () => {
    clearAuth();
    router.replace("/");
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    setCreating(true);
    try {
      const res = await createMentorshipSession({ title: title.trim(), language });
      router.push(`/session/${res.session.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create session");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim()) return;
    setError("");
    setJoining(true);
    try {
      const res = await joinMentorshipSession(roomCode.trim().toUpperCase());
      router.push(`/session/${res.session.roomCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join session");
    } finally {
      setJoining(false);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(`code-${code}`);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  const handleCopyInviteLink = async (code: string) => {
    try {
      const link = `${window.location.origin}/session/${code}`;
      await navigator.clipboard.writeText(link);
      setCopiedKey(`link-${code}`);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div
        style={{ backgroundColor: "#F9FAFB", color: "#064E3B" }}
        className="min-h-screen flex items-center justify-center px-4"
      >
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <span
            className="h-2 w-2 rounded-full animate-pulse"
            style={{ backgroundColor: "#047857" }}
          />
          <span>Loading your workspace...</span>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: "#F9FAFB", color: "#111827" }}
      className="min-h-screen flex flex-col"
    >
      <header
        style={{ backgroundColor: "#064E3B", color: "#FFFFFF" }}
        className="sticky top-0 z-20 shadow-xs"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{ backgroundColor: "#10B981", color: "#064E3B" }}
              className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
            >
              <Code2 className="w-4 h-4" />
            </div>
            <span className="font-bold tracking-tight text-base text-white truncate">
              PairDesk
            </span>
            <span
              style={{ backgroundColor: "rgba(255,255,255,0.14)", color: "#D1FAE5" }}
              className="hidden sm:inline-block text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded"
            >
              {user?.role}
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-white leading-tight">
                {user?.fullName}
              </p>
              <p className="text-[11px] leading-tight" style={{ color: "#A7F3D0" }}>
                {user?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF" }}
              className="px-3 py-1.5 rounded-lg hover:opacity-90 text-xs font-medium flex items-center gap-1.5 transition-opacity cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <p
              style={{ color: "#047857" }}
              className="text-xs font-mono font-bold uppercase tracking-wider"
            >
              {user?.role === "mentor" ? "Mentor Studio" : "Student Workspace"}
            </p>
            <h1 className="text-2xl font-bold tracking-tight mt-1" style={{ color: "#111827" }}>
              Welcome, {user?.fullName?.split(" ")[0]}
            </h1>
            <p className="text-sm mt-1" style={{ color: "#6B7280" }}>
              {user?.role === "mentor"
                ? "Create a 1-on-1 coding room and share the room code or invite link with your student."
                : "Enter a room code or open an invite link from your mentor to start coding."}
            </p>
          </div>
        </div>

        {error && (
          <div
            style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", color: "#B91C1C" }}
            className="px-4 py-3 rounded-lg border text-sm"
          >
            {error}
          </div>
        )}

        <section
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
          className="rounded-2xl border shadow-xs p-5 sm:p-6"
        >
          {user?.role === "mentor" ? (
            <form onSubmit={handleCreateSession} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold" style={{ color: "#111827" }}>
                <Plus className="w-4 h-4" style={{ color: "#047857" }} />
                <span>Start a New 1-on-1 Session</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-6">
                  <label
                    htmlFor="sessionTitle"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: "#374151" }}
                  >
                    Session Title
                  </label>
                  <input
                    id="sessionTitle"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. React Hooks & State Review"
                    style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                    className="w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                  />
                </div>

                <div className="md:col-span-3">
                  <label
                    htmlFor="sessionLang"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: "#374151" }}
                  >
                    Primary Language
                  </label>
                  <select
                    id="sessionLang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                    className="w-full px-3 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                  >
                    {LANGUAGES.map((lang) => (
                      <option key={lang.value} value={lang.value}>
                        {lang.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={creating}
                    style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
                    className="w-full py-2.5 px-4 rounded-lg hover:opacity-95 disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer"
                  >
                    <span>{creating ? "Creating..." : "Create Room"}</span>
                    {!creating && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleJoinSession} className="space-y-4">
              <div className="flex items-center gap-2 text-sm font-bold" style={{ color: "#111827" }}>
                <Users className="w-4 h-4" style={{ color: "#047857" }} />
                <span>Join a Mentorship Room</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-8 md:col-span-9">
                  <label
                    htmlFor="joinCode"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: "#374151" }}
                  >
                    6-Character Room Code
                  </label>
                  <input
                    id="joinCode"
                    type="text"
                    required
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="e.g. K7M9P2"
                    style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                    className="w-full px-3 py-2.5 rounded-lg border text-sm font-mono tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                  />
                </div>

                <div className="sm:col-span-4 md:col-span-3 flex items-end">
                  <button
                    type="submit"
                    disabled={joining}
                    style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
                    className="w-full py-2.5 px-4 rounded-lg hover:opacity-95 disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer"
                  >
                    <span>{joining ? "Joining..." : "Join Room"}</span>
                    {!joining && <ArrowRight className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: "#111827" }}>
              <Clock className="w-4 h-4" style={{ color: "#6B7280" }} />
              <span>Your Sessions</span>
            </h2>
            <span className="text-xs font-mono" style={{ color: "#6B7280" }}>
              {sessions.length} total
            </span>
          </div>

          {sessions.length === 0 ? (
            <div
              style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB" }}
              className="rounded-2xl border border-dashed p-10 text-center"
            >
              <p className="text-sm font-semibold" style={{ color: "#111827" }}>
                No sessions yet
              </p>
              <p className="text-xs mt-1" style={{ color: "#6B7280" }}>
                {user?.role === "mentor"
                  ? "Create your first session above to generate a room code."
                  : "Join a room using a code from your mentor to see it listed here."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sessions.map((session) => {
                const statusStyle =
                  session.status === "active"
                    ? { backgroundColor: "#ECFDF5", color: "#065F46", borderColor: "#A7F3D0" }
                    : session.status === "waiting"
                    ? { backgroundColor: "#FFFBEB", color: "#92400E", borderColor: "#FDE68A" }
                    : { backgroundColor: "#F3F4F6", color: "#4B5563", borderColor: "#E5E7EB" };

                const peer =
                  user?.role === "mentor"
                    ? typeof session.studentId === "object" && session.studentId
                      ? session.studentId.fullName
                      : "Waiting for student"
                    : typeof session.mentorId === "object" && session.mentorId
                    ? session.mentorId.fullName
                    : "Mentor";

                const startSource = session.startedAt || session.createdAt;

                return (
                  <div
                    key={session._id}
                    style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
                    className="rounded-xl border hover:border-emerald-400 shadow-xs p-5 flex flex-col justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="text-base font-bold leading-snug" style={{ color: "#111827" }}>
                          {session.title}
                        </h3>
                        <span
                          style={statusStyle}
                          className="text-[11px] font-mono uppercase px-2 py-0.5 rounded border shrink-0"
                        >
                          {session.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: "#4B5563" }}>
                        <span className="flex items-center gap-1.5">
                          <Code2 className="w-3.5 h-3.5" style={{ color: "#047857" }} />
                          {session.language}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />
                          {peer}
                        </span>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono pt-0.5"
                        style={{ color: "#6B7280" }}
                      >
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" style={{ color: "#047857" }} />
                          {formatDate(startSource)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" style={{ color: "#047857" }} />
                          {formatStartTime(startSource)}
                        </span>
                        <span className="flex items-center gap-1">
                          <Timer className="w-3 h-3" style={{ color: "#047857" }} />
                          {formatDuration(session, nowMs)}
                        </span>
                      </div>
                    </div>

                    <div
                      style={{ borderColor: "#F3F4F6" }}
                      className="pt-3 border-t flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(session.roomCode)}
                          style={{ backgroundColor: "#F9FAFB", borderColor: "#E5E7EB", color: "#111827" }}
                          className="px-2.5 py-1.5 rounded-md border text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
                          title="Copy room code"
                        >
                          <span>{session.roomCode}</span>
                          {copiedKey === `code-${session.roomCode}` ? (
                            <Check className="w-3.5 h-3.5" style={{ color: "#047857" }} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" style={{ color: "#6B7280" }} />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyInviteLink(session.roomCode)}
                          style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#064E3B" }}
                          className="px-2.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Copy invite link"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>{copiedKey === `link-${session.roomCode}` ? "Copied" : "Copy Link"}</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => router.push(`/session/${session.roomCode}`)}
                        style={{ backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", color: "#065F46" }}
                        className="px-3.5 py-1.5 rounded-md border text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:opacity-90"
                      >
                        <span>{session.status === "ended" ? "View Snapshot" : "Open Studio"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}