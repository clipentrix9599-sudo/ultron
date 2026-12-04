import { NextResponse } from "next/server";
import { Type } from "@google/genai";
import { generateWithFallback } from "@/lib/gemini";
import type { MeetingSummaryData } from "@/lib/types";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      transcript?: string;
      meetingTitle?: string;
    };
    const transcript = body.transcript?.trim();
    if (!transcript || transcript.length < 15) {
      return NextResponse.json(
        { error: "Transcript is too short to summarize." },
        { status: 400 }
      );
    }

    const { response } = await generateWithFallback({
      contents: `Meeting Title Hint: ${
        body.meetingTitle || "Live Briefing"
      }\n\nTRANSCRIPT:\n${transcript}`,
      config: {
        systemInstruction: `You are ULTRON, summarizing a live meeting or speakerphone call for Boss.
Produce a sharp, accurate executive summary, key decisions, concrete action items, and durable memory facts (people, tasks, commitments, goals) to store in Boss's long-term memory.`,
        temperature: 0.3,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            keyDecisions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            actionItems: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  task: { type: Type.STRING },
                  owner: { type: Type.STRING },
                  due: { type: Type.STRING },
                },
                required: ["task"],
              },
            },
            extractedMemories: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  category: {
                    type: Type.STRING,
                    enum: [
                      "identity",
                      "goal",
                      "preference",
                      "person",
                      "task",
                      "meeting_note",
                    ],
                  },
                  content: { type: Type.STRING },
                  importance: { type: Type.INTEGER },
                },
                required: ["category", "content", "importance"],
              },
            },
          },
          required: [
            "title",
            "summary",
            "keyDecisions",
            "actionItems",
            "extractedMemories",
          ],
        },
      },
    });

    const data = JSON.parse(response.text || "{}") as MeetingSummaryData;
    return NextResponse.json(data);
  } catch (err: unknown) {
    const msg =
      err instanceof Error ? err.message : "Meeting summary failed.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
