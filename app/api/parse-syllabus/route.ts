const SYSTEM_PROMPT =
  'You are a syllabus parser. Extract the course topics from the provided syllabus text and return ONLY a valid JSON array. No markdown, no explanation, no preamble. The format must be: [{ "unit": "Unit 1: Title", "topics": ["1.1 Topic", "1.2 Topic"] }]. Group topics by unit. If units are not clearly defined, create logical groups of 5-8 topics each.';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      text?: unknown;
      subjectName?: unknown;
    };

    if (typeof body.text !== "string" || body.text.trim().length === 0) {
      return Response.json({ error: "Missing syllabus text." }, { status: 400 });
    }

    if (
      typeof body.subjectName !== "string" ||
      body.subjectName.trim().length === 0
    ) {
      return Response.json({ error: "Missing subject name." }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: "ANTHROPIC_API_KEY is not configured." },
        { status: 500 }
      );
    }

    const anthropicResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 2000,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: `Subject: ${body.subjectName}\n\nSyllabus text:\n${body.text}`,
          },
        ],
      }),
    });

    if (!anthropicResponse.ok) {
      const errorText = await anthropicResponse.text();
      return Response.json(
        { error: `Anthropic request failed: ${errorText}` },
        { status: 500 }
      );
    }

    const data = (await anthropicResponse.json()) as {
      content?: { type: string; text?: string }[];
    };
    const text = data.content?.find((item) => item.type === "text")?.text;

    if (!text) {
      return Response.json(
        { error: "Anthropic returned no parseable text." },
        { status: 500 }
      );
    }

    const parsed = JSON.parse(text);
    if (!Array.isArray(parsed)) {
      return Response.json(
        { error: "Parser did not return a JSON array." },
        { status: 500 }
      );
    }

    return Response.json(parsed);
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unexpected syllabus parsing error.",
      },
      { status: 500 }
    );
  }
}
