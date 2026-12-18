"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Code2,
  Copy,
  FileCode2,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Play,
  Send,
  StopCircle,
  Timer,
  Video,
  VideoOff,
} from "lucide-react";
import {
  endMentorshipSession,
  fetchMe,
  fetchSessionByCode,
  getStoredUser,
  getToken,
  runCode,
} from "@/lib/api";
import { getSocket } from "@/lib/socket";
import { ChatMessage, MentorshipSession, UserProfile } from "@/lib/types";

const LANGUAGES = [
  { value: "javascript", label: "JavaScript" },
  { value: "typescript", label: "TypeScript" },
  { value: "python", label: "Python" },
  { value: "java", label: "Java" },
  { value: "cpp", label: "C++" },
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
];

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
};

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

function formatDuration(session: ExtendedSession | null, nowMs: number) {
  if (!session) return "00:00";
  const startRaw = session.startedAt || session.createdAt;
  if (!startRaw) return "00:00";
  const startMs = new Date(startRaw).getTime();
  if (Number.isNaN(startMs)) return "00:00";

  const totalSec =
    typeof session.durationSeconds === "number" && session.durationSeconds >= 0
      ? session.durationSeconds
      : session.status === "ended" && session.endedAt
      ? Math.max(0, Math.floor((new Date(session.endedAt).getTime() - startMs) / 1000))
      : nowMs > 0
      ? Math.max(0, Math.floor((nowMs - startMs) / 1000))
      : 0;

  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (hrs > 0) return `${hrs}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

function SessionStudioContent() {
  const params = useParams();
  const router = useRouter();
  const roomCode = String(params?.roomCode || "").toUpperCase();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<ExtendedSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [nowMs, setNowMs] = useState(0);

  const [code, setCode] = useState("");
  const [language, setLanguage] = useState("javascript");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [connected, setConnected] = useState(false);
  const [ending, setEnding] = useState(false);

  const [running, setRunning] = useState(false);
  const [runOutput, setRunOutput] = useState("");
  const [runError, setRunError] = useState(false);
  const [stdin, setStdin] = useState("");
  const [htmlPreview, setHtmlPreview] = useState("");

  const [mobileTab, setMobileTab] = useState<"editor" | "video" | "chat">("editor");

  const [inCall, setInCall] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [remoteSocketId, setRemoteSocketId] = useState<string | null>(null);
  const [hasRemoteStream, setHasRemoteStream] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const isRemoteCodeUpdateRef = useRef(false);

  const isEnded = session?.status === "ended";

  useEffect(() => {
    setNowMs(Date.now());
    if (isEnded) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isEnded]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const cleanupCall = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    setInCall(false);
    setHasRemoteStream(false);
  }, []);

  const ensurePeerConnection = useCallback(
    (targetSocketId?: string) => {
      if (pcRef.current) return pcRef.current;

      const socket = getSocket();
      const pc = new RTCPeerConnection(ICE_SERVERS);

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.ontrack = (event) => {
        if (remoteVideoRef.current && event.streams[0]) {
          remoteVideoRef.current.srcObject = event.streams[0];
          setHasRemoteStream(true);
        }
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("webrtc-ice-candidate", {
            roomCode,
            candidate: event.candidate,
            toSocketId: targetSocketId || remoteSocketId || undefined,
          });
        }
      };

      pcRef.current = pc;
      return pc;
    },
    [roomCode, remoteSocketId]
  );

  const ensureLocalMedia = useCallback(async () => {
    if (localStreamRef.current) return localStreamRef.current;
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    localStreamRef.current = stream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = stream;
    }
    setMicOn(true);
    setCamOn(true);
    return stream;
  }, []);

  const startCall = async () => {
    if (isEnded) return;
    try {
      await ensureLocalMedia();
      const pc = ensurePeerConnection(remoteSocketId || undefined);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      getSocket().emit("webrtc-offer", {
        roomCode,
        offer,
        toSocketId: remoteSocketId || undefined,
      });
      setInCall(true);
    } catch (err) {
      console.error("Start call error:", err);
      setError("Could not access camera/microphone. Please check browser permissions.");
    }
  };

  const toggleMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !micOn;
    stream.getAudioTracks().forEach((t) => (t.enabled = next));
    setMicOn(next);
  };

  const toggleCam = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !camOn;
    stream.getVideoTracks().forEach((t) => (t.enabled = next));
    setCamOn(next);
  };

  useEffect(() => {
    const token = getToken();
    const stored = getStoredUser();
    if (!token || !stored) {
      router.replace(`/?next=${encodeURIComponent(`/session/${roomCode}`)}`);
      return;
    }

    let mounted = true;
    const init = async () => {
      try {
        const meRes = await fetchMe();
        const sessionRes = await fetchSessionByCode(roomCode);
        if (!mounted) return;

        setUser(meRes.user);
        setSession(sessionRes.session as ExtendedSession);
        setCode(sessionRes.session.codeContent || "");
        setLanguage(sessionRes.session.language || "javascript");
        setMessages(sessionRes.session.messages || []);
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Could not load session");
      } finally {
        if (mounted) setLoading(false);
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [roomCode, router]);

  useEffect(() => {
    if (!user || !session?._id) return;

    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }

    const onConnect = () => {
      setConnected(true);
      socket.emit("join-room", { roomCode, user });
    };

    const onDisconnect = () => setConnected(false);

    const onPeerJoined = ({ socketId }: { socketId: string }) => {
      setRemoteSocketId(socketId);
    };

    const onPeerLeft = () => {
      setRemoteSocketId(null);
      setHasRemoteStream(false);
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    };

    const onCodeUpdate = ({
      codeContent,
      language: nextLang,
    }: {
      codeContent?: string;
      language?: string;
    }) => {
      if (typeof codeContent === "string") {
        isRemoteCodeUpdateRef.current = true;
        setCode(codeContent);
      }
      if (typeof nextLang === "string") {
        setLanguage(nextLang);
      }
    };

    const onLanguageUpdate = ({ language: nextLang }: { language: string }) => {
      setLanguage(nextLang);
    };

    const onNewMessage = (msg: ChatMessage) => {
      setMessages((prev) => [...prev, msg]);
    };

    const onSessionEnded = () => {
      setSession((prev) =>
        prev ? { ...prev, status: "ended", endedAt: new Date().toISOString() } : prev
      );
      cleanupCall();
      router.push("/dashboard");
    };

    const onOffer = async ({
      offer,
      fromSocketId,
    }: {
      offer: RTCSessionDescriptionInit;
      fromSocketId: string;
    }) => {
      try {
        setRemoteSocketId(fromSocketId);
        await ensureLocalMedia();
        const pc = ensurePeerConnection(fromSocketId);
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc-answer", { roomCode, answer, toSocketId: fromSocketId });
        setInCall(true);
      } catch (err) {
        console.error("WebRTC offer handling error:", err);
      }
    };

    const onAnswer = async ({ answer }: { answer: RTCSessionDescriptionInit }) => {
      try {
        if (pcRef.current) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
        }
      } catch (err) {
        console.error("WebRTC answer handling error:", err);
      }
    };

    const onIceCandidate = async ({ candidate }: { candidate: RTCIceCandidateInit }) => {
      try {
        if (pcRef.current && candidate) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      } catch (err) {
        console.error("ICE candidate error:", err);
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("peer-joined", onPeerJoined);
    socket.on("peer-left", onPeerLeft);
    socket.on("code-update", onCodeUpdate);
    socket.on("language-update", onLanguageUpdate);
    socket.on("new-message", onNewMessage);
    socket.on("session-ended", onSessionEnded);
    socket.on("webrtc-offer", onOffer);
    socket.on("webrtc-answer", onAnswer);
    socket.on("webrtc-ice-candidate", onIceCandidate);

    if (socket.connected) onConnect();

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("peer-joined", onPeerJoined);
      socket.off("peer-left", onPeerLeft);
      socket.off("code-update", onCodeUpdate);
      socket.off("language-update", onLanguageUpdate);
      socket.off("new-message", onNewMessage);
      socket.off("session-ended", onSessionEnded);
      socket.off("webrtc-offer", onOffer);
      socket.off("webrtc-answer", onAnswer);
      socket.off("webrtc-ice-candidate", onIceCandidate);
      cleanupCall();
    };
  }, [user, session?._id, roomCode, router, ensureLocalMedia, ensurePeerConnection, cleanupCall]);

  const handleCodeChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    if (isEnded) return;
    const nextCode = e.target.value;
    setCode(nextCode);

    if (isRemoteCodeUpdateRef.current) {
      isRemoteCodeUpdateRef.current = false;
      return;
    }

    getSocket().emit("code-change", { roomCode, codeContent: nextCode, language });
  };

  const handleLanguageChange = (nextLang: string) => {
    if (isEnded) return;
    setLanguage(nextLang);
    setRunError(false);
    setRunOutput("");
    if (nextLang !== "html") {
      setHtmlPreview("");
    }
    getSocket().emit("language-change", { roomCode, language: nextLang });
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !user || isEnded) return;
    getSocket().emit("chat-message", {
      roomCode,
      content: chatInput.trim(),
      sender: user,
    });
    setChatInput("");
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      const link = `${window.location.origin}/session/${roomCode}`;
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const handleRunCode = async () => {
    setRunning(true);
    setRunError(false);

    if (language === "html") {
      setHtmlPreview(code);
      setRunOutput("");
      setRunning(false);
      return;
    }

    try {
      const result = await runCode({ language, code, stdin });
      setRunOutput(result.output || "(No output)");
      setRunError(Boolean(result.stderr) || result.code !== 0);
    } catch (err) {
      setRunError(true);
      setRunOutput(err instanceof Error ? err.message : "Execution failed");
    } finally {
      setRunning(false);
    }
  };

  const handleEndSession = async () => {
    if (!session || user?.role !== "mentor") return;
    setEnding(true);
    try {
      const res = await endMentorshipSession(roomCode);
      setSession(res.session as ExtendedSession);
      getSocket().emit("session-ended", { roomCode });
      cleanupCall();
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not end session");
    } finally {
      setEnding(false);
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
          <span>Opening studio {roomCode}...</span>
        </div>
      </div>
    );
  }

  if (error && !session) {
    return (
      <div
        style={{ backgroundColor: "#F9FAFB" }}
        className="min-h-screen flex items-center justify-center px-4"
      >
        <div
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
          className="max-w-md w-full rounded-2xl border shadow-sm p-6 text-center space-y-4"
        >
          <p className="text-sm font-medium" style={{ color: "#B91C1C" }}>
            {error}
          </p>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
            className="px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const lineCount = Math.max(1, code.split("\n").length);
  const startSource = session?.startedAt || session?.createdAt;

  return (
    <div
      style={{ backgroundColor: "#F9FAFB", color: "#111827" }}
      className="h-screen flex flex-col overflow-hidden"
    >
      <header
        style={{ backgroundColor: "#064E3B", color: "#FFFFFF" }}
        className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF" }}
            className="p-1.5 rounded-lg hover:opacity-90 cursor-pointer shrink-0"
            title="Back to dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 flex items-center gap-2.5">
            <h1 className="text-xs sm:text-sm font-bold text-white truncate">
              {session?.title}
            </h1>
            <span
              style={{
                backgroundColor: isEnded
                  ? "rgba(255,255,255,0.16)"
                  : connected
                  ? "rgba(16,185,129,0.22)"
                  : "rgba(245,158,11,0.25)",
                color: isEnded ? "#E5E7EB" : connected ? "#A7F3D0" : "#FDE68A",
              }}
              className="hidden sm:inline-flex items-center gap-1 text-[10px] font-mono uppercase px-1.5 py-0.5 rounded shrink-0"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: isEnded ? "#9CA3AF" : connected ? "#34D399" : "#FBBF24",
                }}
              />
              {isEnded ? "Snapshot" : connected ? "Live" : "Connecting"}
            </span>

            <div
              className="hidden xl:flex items-center gap-3 text-[11px] font-mono pl-2 border-l"
              style={{ borderColor: "rgba(255,255,255,0.18)", color: "#D1FAE5" }}
            >
              <span className="flex items-center gap-1">
                <Calendar className="w-3 h-3" style={{ color: "#34D399" }} />
                {formatDate(startSource)}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" style={{ color: "#34D399" }} />
                {formatStartTime(startSource)}
              </span>
              <span className="flex items-center gap-1">
                <Timer className="w-3 h-3" style={{ color: "#34D399" }} />
                {formatDuration(session, nowMs)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyCode}
            style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF" }}
            className="px-2.5 py-1.5 rounded-md text-xs font-mono font-medium flex items-center gap-1.5 cursor-pointer"
            title="Copy room code"
          >
            <span>{roomCode}</span>
            {copied ? (
              <Check className="w-3.5 h-3.5" style={{ color: "#34D399" }} />
            ) : (
              <Copy className="w-3.5 h-3.5" style={{ color: "#A7F3D0" }} />
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyInviteLink}
            style={{ backgroundColor: "rgba(255,255,255,0.12)", color: "#FFFFFF" }}
            className="px-2.5 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 cursor-pointer"
            title="Copy invite link"
          >
            <Link2 className="w-3.5 h-3.5" style={{ color: "#34D399" }} />
            <span className="hidden sm:inline">{linkCopied ? "Link Copied" : "Copy Link"}</span>
          </button>

          {user?.role === "mentor" && !isEnded && (
            <button
              type="button"
              onClick={handleEndSession}
              disabled={ending}
              style={{ backgroundColor: "#DC2626", color: "#FFFFFF" }}
              className="px-2.5 sm:px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <StopCircle className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{ending ? "Ending..." : "End Session"}</span>
            </button>
          )}
        </div>
      </header>

      {isEnded && (
        <div
          style={{ backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", color: "#064E3B" }}
          className="px-4 py-2 border-b text-xs flex flex-wrap items-center justify-between gap-2 shrink-0"
        >
          <span className="flex flex-wrap items-center gap-2 font-medium">
            <FileCode2 className="w-3.5 h-3.5 shrink-0" style={{ color: "#047857" }} />
            <span>
              Saved Snapshot ({formatDate(startSource)} · {formatStartTime(startSource)} · Duration:{" "}
              {formatDuration(session, nowMs)}) — read-only.
            </span>
          </span>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            style={{ color: "#047857" }}
            className="font-bold hover:underline cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      )}

      <div
        style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
        className="lg:hidden grid grid-cols-3 border-b shrink-0"
      >
        {(
          [
            { id: "editor", label: "Editor", icon: Code2 },
            { id: "video", label: "Video", icon: Video },
            { id: "chat", label: "Chat", icon: MessageSquare },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMobileTab(tab.id)}
              style={
                active
                  ? { borderColor: "#047857", color: "#047857", backgroundColor: "#ECFDF5" }
                  : { borderColor: "transparent", color: "#6B7280" }
              }
              className="py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer"
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <section
          style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
          className={`flex-1 min-w-0 flex flex-col border-r ${
            mobileTab !== "editor" ? "hidden lg:flex" : "flex"
          }`}
        >
          <div
            style={{ backgroundColor: "#F9FAFB", borderColor: "#E5E7EB" }}
            className="h-10 shrink-0 px-3 border-b flex items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 text-xs" style={{ color: "#374151" }}>
              <Code2 className="w-3.5 h-3.5" style={{ color: "#047857" }} />
              <span className="font-mono font-medium">
                {isEnded ? "saved-code-snapshot" : "shared-workspace"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={language}
                disabled={isEnded}
                onChange={(e) => handleLanguageChange(e.target.value)}
                style={{ backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#111827" }}
                className="px-2 py-1 rounded border text-xs font-medium focus:outline-none disabled:opacity-50"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleRunCode}
                disabled={running}
                style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
                className="px-3 py-1 rounded text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3 h-3" />
                <span>{running ? "Running..." : "Run"}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 flex overflow-hidden">
            <div
              style={{ backgroundColor: "#F9FAFB", borderColor: "#E5E7EB", color: "#9CA3AF" }}
              className="w-11 shrink-0 py-3.5 border-r select-none text-right pr-2.5 font-mono text-xs leading-6 overflow-hidden"
            >
              {Array.from({ length: lineCount }).map((_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>

            <textarea
              value={code}
              readOnly={isEnded}
              onChange={handleCodeChange}
              spellCheck={false}
              style={{
                backgroundColor: isEnded ? "#F9FAFB" : "#FFFFFF",
                color: "#111827",
                fontFamily: "var(--font-jetbrains-mono), monospace",
              }}
              className="flex-1 h-full p-3.5 font-mono text-sm leading-6 resize-none focus:outline-none"
              placeholder="// Start writing code together..."
            />
          </div>

          {/* Output Console / HTML Live Preview */}
          <div
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
            className="h-44 shrink-0 border-t flex flex-col"
          >
            <div
              style={{ backgroundColor: "#F9FAFB", borderColor: "#E5E7EB" }}
              className="h-8 px-3 border-b flex items-center justify-between text-xs font-mono"
            >
              <span style={{ color: runError ? "#B91C1C" : "#064E3B" }} className="font-semibold">
                {language === "html"
                  ? "HTML Live Preview"
                  : `Output ${runError ? "(Error)" : ""}`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setRunOutput("");
                  setHtmlPreview("");
                  setRunError(false);
                }}
                className="text-[11px] underline cursor-pointer"
                style={{ color: "#6B7280" }}
              >
                Clear
              </button>
            </div>

            <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-3">
              {language === "html" ? (
                htmlPreview ? (
                  <iframe
                    title="HTML Preview"
                    srcDoc={htmlPreview}
                    sandbox="allow-scripts"
                    className="md:col-span-3 w-full h-full bg-white"
                  />
                ) : (
                  <div
                    className="md:col-span-3 p-2.5 text-xs font-mono"
                    style={{ color: "#6B7280" }}
                  >
                    Click Run to preview HTML.
                  </div>
                )
              ) : (
                <>
                  <pre
                    className="md:col-span-2 p-2.5 overflow-auto text-xs font-mono whitespace-pre-wrap"
                    style={{ color: runError ? "#B91C1C" : "#111827" }}
                  >
                    {runOutput || "Click Run to execute JS, TS, Python, Java, or C++."}
                  </pre>
                  <textarea
                    value={stdin}
                    onChange={(e) => setStdin(e.target.value)}
                    placeholder="Optional stdin..."
                    style={{ borderColor: "#E5E7EB", backgroundColor: "#F9FAFB" }}
                    className="p-2 border-t md:border-t-0 md:border-l text-xs font-mono resize-none focus:outline-none"
                  />
                </>
              )}
            </div>
          </div>
        </section>

        <aside
          style={{ backgroundColor: "#F9FAFB" }}
          className="w-full lg:w-[360px] xl:w-[400px] shrink-0 flex flex-col min-h-0"
        >
          <div
            style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
            className={`p-3 border-b space-y-2.5 shrink-0 ${
              mobileTab !== "video" ? "hidden lg:block" : "block"
            }`}
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="relative aspect-video rounded-lg bg-slate-900 overflow-hidden">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                <span className="absolute bottom-1.5 left-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/60 text-white">
                  You ({user?.role})
                </span>
              </div>

              <div
                style={{ backgroundColor: "#F3F4F6", borderColor: "#E5E7EB" }}
                className="relative aspect-video rounded-lg border overflow-hidden flex items-center justify-center"
              >
                <video
                  ref={remoteVideoRef}
                  autoPlay
                  playsInline
                  className={`w-full h-full object-cover ${hasRemoteStream ? "block" : "hidden"}`}
                />
                {!hasRemoteStream && (
                  <span className="text-[11px] font-medium text-center px-2" style={{ color: "#6B7280" }}>
                    {isEnded
                      ? "Session completed"
                      : remoteSocketId
                      ? "Peer connected"
                      : "Waiting for peer"}
                  </span>
                )}
                <span className="absolute bottom-1.5 left-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/70 text-white">
                  Partner
                </span>
              </div>
            </div>

            {!isEnded && (
              <div className="flex items-center justify-center gap-2">
                {!inCall ? (
                  <button
                    type="button"
                    onClick={startCall}
                    style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
                    className="flex-1 py-1.5 px-3 rounded-md hover:opacity-95 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    Start Call
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={toggleMic}
                      style={
                        micOn
                          ? { backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#374151" }
                          : { backgroundColor: "#FEF2F2", borderColor: "#FECACA", color: "#DC2626" }
                      }
                      className="p-2 rounded-md border cursor-pointer"
                      title={micOn ? "Mute" : "Unmute"}
                    >
                      {micOn ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={toggleCam}
                      style={
                        camOn
                          ? { backgroundColor: "#FFFFFF", borderColor: "#D1D5DB", color: "#374151" }
                          : { backgroundColor: "#FEF2F2", borderColor: "#FECACA", color: "#DC2626" }
                      }
                      className="p-2 rounded-md border cursor-pointer"
                      title={camOn ? "Turn off camera" : "Turn on camera"}
                    >
                      {camOn ? (
                        <Video className="w-3.5 h-3.5" />
                      ) : (
                        <VideoOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={cleanupCall}
                      style={{ backgroundColor: "#DC2626", color: "#FFFFFF" }}
                      className="flex-1 py-1.5 px-3 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <PhoneOff className="w-3.5 h-3.5" />
                      Leave Call
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <div
            className={`flex-1 min-h-0 flex flex-col ${
              mobileTab !== "chat" ? "hidden lg:flex" : "flex"
            }`}
          >
            <div
              style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB", color: "#374151" }}
              className="h-9 shrink-0 px-3 border-b flex items-center gap-2 text-xs font-semibold"
            >
              <MessageSquare className="w-3.5 h-3.5" style={{ color: "#047857" }} />
              <span>Session Chat</span>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
              {messages.map((msg, idx) => {
                if (msg.isSystem || msg.senderRole === "system") {
                  return (
                    <div key={msg._id || idx} className="text-center">
                      <span
                        style={{ backgroundColor: "#E5E7EB", color: "#4B5563" }}
                        className="inline-block text-[11px] font-medium px-2.5 py-1 rounded-full"
                      >
                        {msg.content}
                      </span>
                    </div>
                  );
                }

                const isMe = msg.senderName === user?.fullName && msg.senderRole === user?.role;
                return (
                  <div
                    key={msg._id || idx}
                    className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                  >
                    <span className="text-[10px] font-medium mb-0.5 px-1" style={{ color: "#6B7280" }}>
                      {isMe ? "You" : `${msg.senderName} (${msg.senderRole})`}
                    </span>
                    <div
                      style={
                        isMe
                          ? { backgroundColor: "#047857", color: "#FFFFFF" }
                          : { backgroundColor: "#FFFFFF", borderColor: "#E5E7EB", color: "#111827" }
                      }
                      className={`max-w-[85%] px-3 py-2 rounded-lg text-xs leading-relaxed ${
                        isMe ? "" : "border"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendMessage}
              style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}
              className="p-2.5 border-t flex items-center gap-2 shrink-0"
            >
              <input
                type="text"
                disabled={isEnded}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={isEnded ? "Session ended (snapshot read-only)" : "Type a message..."}
                style={{ backgroundColor: "#F9FAFB", borderColor: "#D1D5DB", color: "#111827" }}
                className="flex-1 px-3 py-2 rounded-lg border text-xs focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={isEnded || !chatInput.trim()}
                style={{ backgroundColor: "#047857", color: "#FFFFFF" }}
                className="p-2 rounded-lg disabled:opacity-40 cursor-pointer"
                title="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function SessionStudioPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{ backgroundColor: "#F9FAFB", color: "#064E3B" }}
          className="min-h-screen flex items-center justify-center px-4 text-sm font-medium"
        >
          Loading session...
        </div>
      }
    >
      <SessionStudioContent />
    </Suspense>
  );
}