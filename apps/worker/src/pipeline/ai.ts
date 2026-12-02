import { GoogleGenAI } from "@google/genai";

export interface AiAnalysisResult {
  caption: string | null;
  tags: string[];
  embedding: number[] | null;
}

/**
 * Uses Gemini multimodal Flash to generate a concise Portuguese editorial caption
 * and semantic tags, then creates a 768-dim embedding for pgvector semantic search.
 * Gracefully skips if GEMINI_API_KEY is not configured yet.
 */
export async function analyzeWithGemini(
  previewWebpBuffer: Buffer
): Promise<AiAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { caption: null, tags: [], embedding: null };
  }

  const ai = new GoogleGenAI({ apiKey });

  const prompt = [
    "Você é curador de um portfólio fotográfico autoral.",
    "Analise esta fotografia e responda APENAS em JSON válido com o formato:",
    '{ "caption": "frase poética e concisa em português (máx. 140 caracteres)", "tags": ["tag1", "tag2", "tag3", "tag4", "tag5"] }',
    "Use tags curtas em minúsculas, sem #, descrevendo cena, clima, luz e sujeito.",
  ].join("\n");

  const genRes = await ai.models.generateContent({
    model: "gemini-2.5-flash",
    contents: [
      {
        role: "user",
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: "image/webp",
              data: previewWebpBuffer.toString("base64"),
            },
          },
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
    },
  });

  let caption: string | null = null;
  let tags: string[] = [];

  try {
    const parsed = JSON.parse(genRes.text ?? "{}") as {
      caption?: string;
      tags?: string[];
    };
    caption = typeof parsed.caption === "string" ? parsed.caption.trim() : null;
    tags = Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t): t is string => typeof t === "string")
          .map((t) => t.toLowerCase().replace(/^#/, "").trim())
          .slice(0, 8)
      : [];
  } catch {
    caption = null;
    tags = [];
  }

  let embedding: number[] | null = null;
  const textToEmbed = [caption, tags.join(", ")].filter(Boolean).join(" — ");
  if (textToEmbed) {
    const embRes = await ai.models.embedContent({
      model: "text-embedding-004",
      contents: textToEmbed,
    });
    const values = embRes.embeddings?.[0]?.values;
    if (values && values.length === 768) {
      embedding = values;
    }
  }

  return { caption, tags, embedding };
}
