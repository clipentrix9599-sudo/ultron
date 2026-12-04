import type {
  CalendarEventItem,
  YouTubeChannelStats,
  YouTubeCommentItem,
  YouTubeVideoItem,
} from "./types";

async function googleFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google API (${res.status}): ${text.slice(0, 300)}`);
  }

  return (await res.json()) as T;
}

export async function fetchTodayCalendarEvents(
  accessToken: string,
  timeZone = "Asia/Kolkata",
  daysAhead = 1
): Promise<CalendarEventItem[]> {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);

  const endRange = new Date(startOfToday);
  endRange.setDate(endRange.getDate() + daysAhead);
  endRange.setHours(23, 59, 59, 999);

  const params = new URLSearchParams({
    timeMin: startOfToday.toISOString(),
    timeMax: endRange.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "20",
    timeZone,
  });

  const data = await googleFetch<{
    items?: Array<{
      id: string;
      summary?: string;
      description?: string;
      location?: string;
      htmlLink?: string;
      hangoutLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  }>(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    accessToken
  );

  return (data.items || []).map((ev) => ({
    id: ev.id,
    summary: ev.summary || "(Untitled Event)",
    start: ev.start?.dateTime || ev.start?.date || "",
    end: ev.end?.dateTime || ev.end?.date || "",
    location: ev.location,
    htmlLink: ev.htmlLink,
    meetLink: ev.hangoutLink,
    description: ev.description,
  }));
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  input: {
    summary: string;
    startIso: string;
    endIso: string;
    description?: string;
    timeZone?: string;
  }
): Promise<CalendarEventItem> {
  const tz = input.timeZone || "Asia/Kolkata";
  const created = await googleFetch<{
    id: string;
    summary?: string;
    htmlLink?: string;
    description?: string;
    start?: { dateTime?: string };
    end?: { dateTime?: string };
  }>("https://www.googleapis.com/calendar/v3/calendars/primary/events", accessToken, {
    method: "POST",
    body: JSON.stringify({
      summary: input.summary,
      description: input.description || "Scheduled via ULTRON AI",
      start: { dateTime: input.startIso, timeZone: tz },
      end: { dateTime: input.endIso, timeZone: tz },
    }),
  });

  return {
    id: created.id,
    summary: created.summary || input.summary,
    start: created.start?.dateTime || input.startIso,
    end: created.end?.dateTime || input.endIso,
    htmlLink: created.htmlLink,
    description: created.description,
  };
}

export async function fetchYouTubeOverview(accessToken: string): Promise<{
  channel: YouTubeChannelStats | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
}> {
  const chData = await googleFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
      };
      statistics?: {
        subscriberCount?: string;
        viewCount?: string;
        videoCount?: string;
      };
      contentDetails?: {
        relatedPlaylists?: { uploads?: string };
      };
    }>;
  }>(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    accessToken
  );

  const ch = chData.items?.[0];
  if (!ch) {
    return { channel: null, videos: [], comments: [] };
  }

  const channel: YouTubeChannelStats = {
    id: ch.id,
    title: ch.snippet?.title || "My Channel",
    customUrl: ch.snippet?.customUrl,
    thumbnailUrl:
      ch.snippet?.thumbnails?.medium?.url || ch.snippet?.thumbnails?.default?.url,
    subscriberCount: ch.statistics?.subscriberCount || "0",
    viewCount: ch.statistics?.viewCount || "0",
    videoCount: ch.statistics?.videoCount || "0",
  };

  const uploadsId = ch.contentDetails?.relatedPlaylists?.uploads;
  if (!uploadsId) {
    return { channel, videos: [], comments: [] };
  }

  const playlistData = await googleFetch<{
    items?: Array<{ contentDetails?: { videoId?: string } }>;
  }>(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=contentDetails&maxResults=6&playlistId=${encodeURIComponent(uploadsId)}`,
    accessToken
  );

  const videoIds = (playlistData.items || [])
    .map((item) => item.contentDetails?.videoId)
    .filter((id): id is string => Boolean(id));

  if (!videoIds.length) {
    return { channel, videos: [], comments: [] };
  }

  const videosData = await googleFetch<{
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        publishedAt?: string;
        thumbnails?: { medium?: { url?: string } };
      };
      statistics?: {
        viewCount?: string;
        likeCount?: string;
        commentCount?: string;
      };
    }>;
  }>(
    `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(videoIds.join(","))}`,
    accessToken
  );

  const videos: YouTubeVideoItem[] = (videosData.items || []).map((v) => ({
    id: v.id,
    title: v.snippet?.title || "Untitled Video",
    publishedAt: v.snippet?.publishedAt || "",
    thumbnailUrl: v.snippet?.thumbnails?.medium?.url,
    viewCount: v.statistics?.viewCount || "0",
    likeCount: v.statistics?.likeCount || "0",
    commentCount: v.statistics?.commentCount || "0",
  }));

  const comments: YouTubeCommentItem[] = [];
  for (const vid of videos.slice(0, 3)) {
    try {
      const threads = await googleFetch<{
        items?: Array<{
          id: string;
          snippet?: {
            topLevelComment?: {
              id: string;
              snippet?: {
                authorDisplayName?: string;
                authorProfileImageUrl?: string;
                textDisplay?: string;
                textOriginal?: string;
                likeCount?: number;
                publishedAt?: string;
              };
            };
          };
        }>;
      }>(
        `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&order=relevance&maxResults=4&videoId=${encodeURIComponent(vid.id)}`,
        accessToken
      );

      for (const th of threads.items || []) {
        const c = th.snippet?.topLevelComment;
        if (!c?.snippet) continue;
        comments.push({
          id: c.id || th.id,
          videoId: vid.id,
          videoTitle: vid.title,
          authorName: c.snippet.authorDisplayName || "Viewer",
          authorProfileImageUrl: c.snippet.authorProfileImageUrl,
          text: c.snippet.textOriginal || c.snippet.textDisplay || "",
          likeCount: c.snippet.likeCount ?? 0,
          publishedAt: c.snippet.publishedAt || "",
        });
      }
    } catch {
      // Comments may be disabled on individual videos; skip gracefully
    }
  }

  return { channel, videos, comments };
}
