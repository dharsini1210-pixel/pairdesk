export type UserRole = "mentor" | "student";

export interface UserProfile {
  id: string;
  _id?: string;
  fullName: string;
  email: string;
  role: UserRole;
  bio?: string;
}

export interface ChatMessage {
  _id?: string;
  senderId?: string | null;
  senderName: string;
  senderRole: "mentor" | "student" | "system";
  content: string;
  isSystem?: boolean;
  createdAt?: string;
}

export type SessionStatus = "waiting" | "active" | "ended";

export interface MentorshipSession {
  _id: string;
  roomCode: string;
  title: string;
  language: string;
  codeContent: string;
  mentorId: UserProfile | string;
  studentId?: UserProfile | string | null;
  status: SessionStatus;
  messages: ChatMessage[];
  endedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}