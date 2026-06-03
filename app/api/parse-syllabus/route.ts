const SYSTEM_PROMPT =
  'You are a syllabus parser. Extract the course topics from the provided syllabus text and return ONLY a valid JSON array. No markdown, no explanation, no preamble. The format must be: [{ "unit": "Unit 1: Title", "topics": ["1.1 Topic", "1.2 Topic"] }]. Group topics by unit. If units are not clearly defined, create logical groups of 5-8 topics each.';

type GeminiResponse = {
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

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return Response.json(
        { error: "GEMINI_API_KEY is not configured." },
        { status: 500 }
      );
    }

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Subject: ${body.subjectName}\n\nSyllabus text:\n${body.text}`,
                },
              ],
            },
          ],
          generationConfig: {
            maxOutputTokens: 2000,
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );

    if (!geminiResponse.ok) {
      const errorText = await geminiResponse.text();
      return Response.json(
        { error: `Gemini request failed: ${errorText}` },
        { status: 500 }
      );
    }

    const data = (await geminiResponse.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("");

    if (!text) {
      return Response.json(
        { error: "Gemini returned no parseable text." },
        { status: 500 }
      );
    }

    const parsed = JSON.parse(cleanJsonText(text));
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

function cleanJsonText(text: string) {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}
