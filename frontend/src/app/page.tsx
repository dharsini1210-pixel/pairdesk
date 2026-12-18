"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Code2, ShieldCheck, Users } from "lucide-react";
import { fetchMe, getStoredUser, getToken, loginUser, saveAuth, signupUser } from "@/lib/api";
import { UserRole } from "@/lib/types";

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [role, setRole] = useState<UserRole>("mentor");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bio, setBio] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();
    if (!token || !stored) {
      setCheckingSession(false);
      return;
    }

    fetchMe()
      .then(() => {
        router.replace("/dashboard");
      })
      .catch(() => {
        setCheckingSession(false);
      });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "login") {
        const res = await loginUser({ email, password });
        saveAuth(res.token, res.user);
      } else {
        const res = await signupUser({ fullName, email, password, role, bio });
        saveAuth(res.token, res.user);
      }
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div
        style={{ backgroundColor: "#FFFFFF", color: "#064E3B" }}
        className="min-h-screen flex items-center justify-center px-4"
      >
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <span
            className="h-2 w-2 rounded-full animate-pulse"
            style={{ backgroundColor: "#047857" }}
          />
          <span>Loading PairDesk...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2">
      {/* LEFT HALF: Deep Forest Green Brand Panel */}
      <div
        style={{
          backgroundColor: "#064E3B",
          backgroundImage:
            "radial-gradient(circle at 20% 20%, rgba(16, 185, 129, 0.22) 0%, transparent 50%), radial-gradient(circle at 80% 80%, rgba(5, 150, 105, 0.25) 0%, transparent 50%)",
          color: "#FFFFFF",
        }}
        className="p-8 sm:p-12 lg:p-16 flex flex-col justify-between"
      >
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div
            style={{ backgroundColor: "#10B981", color: "#064E3B" }}
            className="h-9 w-9 rounded-lg flex items-center justify-center"
          >
            <Code2 className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-white">PairDesk</span>
        </div>

        {/* Hero Copy */}
        <div className="my-12 lg:my-0 space-y-6 max-w-md">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15] text-white">
            Mentorship built for live coding.
          </h1>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: "#A7F3D0" }}>
            Share code in real time, talk face-to-face, and keep every session saved in one calm
            1-on-1 studio.
          </p>

          <div className="space-y-4 pt-4">
            <div className="flex items-center gap-3">
              <Code2 className="w-4 h-4 shrink-0" style={{ color: "#34D399" }} />
              <span className="text-sm font-medium text-white">
                Real-time synced Monaco editor
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Users className="w-4 h-4 shrink-0" style={{ color: "#34D399" }} />
              <span className="text-sm font-medium text-white">
                Private 6-character rooms with video & chat
              </span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: "#34D399" }} />
              <span className="text-sm font-medium text-white">
                Persistent session snapshots in MongoDB
              </span>
            </div>
          </div>
        </div>

        {/* Footer note */}
        <p className="text-xs" style={{ color: "#6EE7B7" }}>
          © 2026 PairDesk · 1-on-1 Mentorship Studio
        </p>
      </div>

      {/* RIGHT HALF: Pure Clean White Auth Form */}
      <div
        style={{ backgroundColor: "#FFFFFF", color: "#111827" }}
        className="p-8 sm:p-12 lg:p-16 flex items-center justify-center"
      >
        <div className="w-full max-w-sm space-y-6">
          {/* Heading */}
          <div>
            <h2 className="text-2xl font-bold tracking-tight" style={{ color: "#111827" }}>
              {mode === "login" ? "Sign in" : "Create account"}
            </h2>
            <p className="text-sm mt-1.5" style={{ color: "#6B7280" }}>
              {mode === "login"
                ? "Welcome back! Enter your details to continue."
                : "Get started as a mentor or student."}
            </p>
          </div>

          {error && (
            <div
              style={{ backgroundColor: "#FEF2F2", borderColor: "#FECACA", color: "#B91C1C" }}
              className="px-3.5 py-2.5 rounded-lg border text-xs sm:text-sm"
            >
              {error}
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: "#374151" }}>
                    I am joining as
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setRole("mentor")}
                      style={
                        role === "mentor"
                          ? { backgroundColor: "#ECFDF5", borderColor: "#047857", color: "#064E3B" }
                          : { backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#4B5563" }
                      }
                      className="py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Mentor
                    </button>
                    <button
                      type="button"
                      onClick={() => setRole("student")}
                      style={
                        role === "student"
                          ? { backgroundColor: "#ECFDF5", borderColor: "#047857", color: "#064E3B" }
                          : { backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#4B5563" }
                      }
                      className="py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer"
                    >
                      Student
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="fullName"
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: "#374151" }}
                  >
                    Full Name
                  </label>
                  <input
                    id="fullName"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Karthik Nair"
                    style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                    className="w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                  />
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: "#374151" }}
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-semibold mb-1.5"
                style={{ color: "#374151" }}
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                className="w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
              />
            </div>

            {mode === "signup" && (
              <div>
                <label
                  htmlFor="bio"
                  className="block text-xs font-semibold mb-1.5"
                  style={{ color: "#374151" }}
                >
                  Bio <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <input
                  id="bio"
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Short intro about you"
                  style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                  className="w-full px-3.5 py-2.5 rounded-lg border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition-colors"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
              className="w-full py-2.5 px-4 rounded-lg hover:opacity-95 disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity cursor-pointer"
            >
              <span>
                {loading
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
              </span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>

          {/* Toggle Link */}
          <p className="text-center text-sm" style={{ color: "#6B7280" }}>
            {mode === "login" ? "Don't have an account? " : "Already have an account? "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login");
                setError("");
              }}
              style={{ color: "#047857" }}
              className="font-semibold hover:underline cursor-pointer"
            >
              {mode === "login" ? "Create one" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}