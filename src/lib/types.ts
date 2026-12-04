export type MemoryCategory =
  | "identity"
  | "goal"
  | "preference"
  | "person"
  | "task"
  | "meeting_note";

export interface MemoryItem {
  id: string;
  category: MemoryCategory;
  content: string;
  importance: number; // 1 to 5
  source: "chat" | "meeting" | "manual";
  createdAt: string;
  updatedAt: string;
}

export interface ChatAction {
  type: "none" | "create_calendar_event" | "read_calendar" | "read_youtube";
  event?: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
  };
}

export interface ChatActionResult {
  status:
    | "none"
    | "created"
    | "fetched"
    | "needs_google_auth"
    | "needs_google_write"
    | "error";
  message?: string;
  eventLink?: string;
  pendingEvent?: ChatAction["event"];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  newMemories?: MemoryItem[];
  actionResult?: ChatActionResult;
}

export interface CalendarEventItem {
  id: string;
  summary: string;
  start: string;
  end: string;
  location?: string;
  htmlLink?: string;
  meetLink?: string;
  description?: string;
}

export interface YouTubeChannelStats {
  id: string;
  title: string;
  customUrl?: string;
  thumbnailUrl?: string;
  subscriberCount: string;
  viewCount: string;
  videoCount: string;
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnailUrl?: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
}

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  authorName: string;
  authorProfileImageUrl?: string;
  text: string;
  likeCount: number;
  publishedAt: string;
}

export interface YouTubeDraftSuggestion {
  ideas: Array<{
    title: string;
    hook: string;
    whyItWorks: string;
  }>;
  commentReplies: Array<{
    commentId: string;
    authorName: string;
    originalComment: string;
    draftReply: string;
  }>;
}

export interface GoogleSessionStatus {
  connected: boolean;
  email?: string;
  name?: string;
  picture?: string;
  hasCalendarRead: boolean;
  hasCalendarWrite: boolean;
  hasYouTubeRead: boolean;
  oauthConfigured: boolean;
}

export interface MorningBriefData {
  generatedAt: string;
  disclaimer: string;
  spokenSummary: string;
  calendarEvents: CalendarEventItem[];
  youtubeStats: YouTubeChannelStats | null;
  latestVideo: YouTubeVideoItem | null;
  marketBrief: string;
  sources: Array<{ title: string; uri: string }>;
  grounded: boolean;
  watchlist: string[];
}

export interface MeetingSummaryData {
  title: string;
  summary: string;
  keyDecisions: string[];
  actionItems: Array<{
    task: string;
    owner?: string;
    due?: string;
  }>;
  extractedMemories: Array<{
    category: MemoryCategory;
    content: string;
    importance: number;
  }>;
}
