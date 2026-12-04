import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { generateWithFallback } from "@/lib/gemini";
import { getGoogleSession } from "@/lib/google-auth";
import { fetchYouTubeOverview } from "@/lib/google-apis";
import type { YouTubeDraftSuggestion } from "@/lib/types";

export const runtime = "nodejs";

export async function GET() {
  try {
    const session = await getGoogleSession();
    if (!session) {
      return NextResponse.json(
        { error: "Google account not connected." },
        { status: 401 }
      );
    }

    const data = await fetchYouTubeOverview(session.accessToken);
    return NextResponse.json(data);
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Failed to fetch YouTube data.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}

export async function POST() {
  try {
    const session = await getGoogleSession();
    if (!session) {
      return NextResponse.json(
        { error: "Google account not connected." },
        { status: 401 }
      );
    }

    const overview = await fetchYouTubeOverview(session.accessToken);
    if (!overview.channel) {
      return NextResponse.json(
        { error: "No YouTube channel found on this Google account." },
        { status: 404 }
      );
    }

    const prompt = `Analyze this YouTube channel and draft creative suggestions for Boss.
Channel: ${overview.channel.title} (${overview.channel.subscriberCount} subscribers, ${overview.channel.viewCount} views)
Latest Videos:
${overview.videos
  .map(
    (v) =>
      `- "${v.title}" (${v.viewCount} views, ${v.likeCount} likes, ${v.commentCount} comments)`
  )
  .join("\n")}

Top Comments to Draft Replies For (DO NOT auto-post; Boss approves first):
${overview.comments
  .slice(0, 6)
  .map(
    (c) =>
      `- commentId: "${c.id}" | author: "${c.authorName}" | video: "${c.videoTitle}" | comment: "${c.text.slice(0, 220)}"`
  )
  .join("\n")}`;

    const { response } = await generateWithFallback({
      contents: prompt,
      config: {
        systemInstruction: `You are ULTRON acting as Boss's elite YouTube strategist.
1. Suggest 3 high-CTR video ideas & titles with hooks tailored to the channel's niche and recent videos.
2. Draft warm, sharp, engaging replies for the top viewer comments listed (using each exact commentId).`,
        temperature: 0.7,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ideas: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  hook: { type: Type.STRING },
                  whyItWorks: { type: Type.STRING },
                },
                required: ["title", "hook", "whyItWorks"],
              },
            },
            commentReplies: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  commentId: { type: Type.STRING },
                  authorName: { type: Type.STRING },
                  originalComment: { type: Type.STRING },
                  draftReply: { type: Type.STRING },
                },
                required: [
                  "commentId",
                  "authorName",
                  "originalComment",
                  "draftReply",
                ],
              },
            },
          },
          required: ["ideas", "commentReplies"],
        },
      },
    });

    const drafts = JSON.parse(response.text || "{}") as YouTubeDraftSuggestion;
    return NextResponse.json(drafts);
  } catch (err: unknown) {
    const msg =
      err instanceof Error
        ? err.message
        : "Failed to generate YouTube drafts.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
