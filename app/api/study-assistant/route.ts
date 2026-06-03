type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

type GeminiStreamChunk = {
  candidates?: {
    content?: {
      parts?: { text?: string }[];
    };
  }[];
};

const GEMINI_MODEL = "gemini-2.5-flash";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      messages?: unknown;
      subjectName?: unknown;
      topics?: unknown;
    };

    if (typeof body.subjectName !== "string" || !body.subjectName.trim()) {
      return Response.json({ error: "Missing subject name." }, { status: 400 });
    }

    if (!Array.isArray(body.topics)) {
      return Response.json({ error: "Missing topics array." }, { status: 400 });
    }

    if (!Array.isArray(body.messages)) {
      return Response.json({ error: "Missing messages array." }, { status: 400 });
    }

    const messages = body.messages.filter(isChatMessage);
    if (messages.length === 0) {
      return Response.json({ error: "No valid messages supplied." }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: "GEMINI_API_KEY is not configured." },
        { status: 500 }
      );
    }

    const topicList = body.topics.map((topic) => String(topic)).join(", ");
    const systemInstruction = `You are a focused study assistant for a Bachelor's engineering student in Nepal preparing for university exams. The student is studying ${body.subjectName}. Their syllabus covers these topics: ${topicList}. Answer questions clearly and concisely - prefer bullet points for lists, use simple language, and relate concepts to exam relevance when possible. Do not go off-topic.`;

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:streamGenerateContent?alt=sse`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }],
          },
          contents: messages.map((message) => ({
            role: message.role === "assistant" ? "model" : "user",
            parts: [{ text: message.content }],
          })),
          generationConfig: {
            maxOutputTokens: 1000,
            temperature: 0.35,
          },
        }),
      }
    );

    if (!response.ok || !response.body) {
      return Response.json(
        { error: await response.text() },
        { status: 500 }
      );
    }

    return new Response(toTextStream(response.body), {
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-cache",
      },
    });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected study assistant error.",
      },
      { status: 500 }
    );
  }
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    (item.role === "user" || item.role === "assistant") &&
    typeof item.content === "string" &&
    item.content.trim().length > 0
  );
}

function toTextStream(body: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream({
    async start(controller) {
      const reader = body.getReader();

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");
        const events = buffer.split("\n\n");
        buffer = events.pop() || "";

        events.forEach((event) => enqueueGeminiEvent(event, controller, encoder));
      }

      if (buffer.trim()) {
        enqueueGeminiEvent(buffer, controller, encoder);
      }

      controller.close();
    },
  });
}

function enqueueGeminiEvent(
  event: string,
  controller: ReadableStreamDefaultController<Uint8Array>,
  encoder: TextEncoder
) {
  event.split("\n").forEach((line) => {
    if (!line.startsWith("data: ")) return;
    const raw = line.slice(6);
    if (raw === "[DONE]") return;

    try {
      const parsed = JSON.parse(raw) as GeminiStreamChunk;
      const text =
        parsed.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("") || "";

      if (text) {
        controller.enqueue(encoder.encode(text));
      }
    } catch {
      // Ignore non-JSON SSE housekeeping frames.
    }
  });
}
