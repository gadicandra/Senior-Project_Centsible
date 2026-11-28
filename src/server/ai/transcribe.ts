import "server-only";
import OpenAI, { AzureOpenAI, toFile } from "openai";
import { z } from "zod";

// Suara → teks (FR 6, arsitektur §0.1): Whisper lewat endpoint OpenAI-compatible (Speaches lokal),
// atau Azure/Foundry bila AI_STT_API_VERSION di-set. Rute audio v1 Azure (/openai/v1/audio/transcriptions)
// menjawab 404 DeploymentNotFound untuk deployment gpt-4o-transcribe, sedangkan rute per-deployment
// (/openai/deployments/<nama>/audio/transcriptions?api-version=…) jalan — jadi Azure memakai AzureOpenAI.

/** Kamus slang dikirim sebagai prompt supaya Whisper menulis "gocap", bukan "go cap". */
const SLANG_PROMPT = "gocap, ceban, goceng, gopek, seceng, cepek, 25rb, 50 ribu, 1,5jt, ojol, gofood, kos, UKT";

const envSchema = z.object({
  AI_STT_BASE_URL: z.url(),
  AI_STT_MODEL: z.string().min(1).max(100),
  AI_STT_API_KEY: z.string().min(1).default("none"),
  AI_STT_API_VERSION: z.string().regex(/^\d{4}-\d{2}-\d{2}(-preview)?$/).optional(),
});

/** null = fitur suara mati (tombol mikrofon disembunyikan, FR 7). */
export function sttConfig() {
  if (process.env.AI_STT_ENABLED !== "true") return null;
  const parsed = envSchema.safeParse({
    AI_STT_BASE_URL: process.env.AI_STT_BASE_URL,
    AI_STT_MODEL: process.env.AI_STT_MODEL,
    AI_STT_API_KEY: process.env.AI_STT_API_KEY || undefined,
    AI_STT_API_VERSION: process.env.AI_STT_API_VERSION || undefined,
  });
  if (!parsed.success) {
    console.error(JSON.stringify({ evt: "ai_config", code: "invalid_env", var: "AI_STT_*" }));
    return null;
  }
  return parsed.data;
}

type SttConfig = NonNullable<ReturnType<typeof sttConfig>>;

/**
 * Speaches/OpenAI: baseURL apa adanya, model = AI_STT_MODEL.
 * Azure (AI_STT_API_VERSION ada): endpoint = origin dari AI_STT_BASE_URL (path /openai/v1 diabaikan),
 * deployment = AI_STT_MODEL → POST {origin}/openai/deployments/{deployment}/audio/transcriptions?api-version=…
 */
export function sttClient(config: SttConfig): OpenAI {
  const common = { apiKey: config.AI_STT_API_KEY, maxRetries: 0, timeout: 20_000 };
  if (!config.AI_STT_API_VERSION) return new OpenAI({ ...common, baseURL: config.AI_STT_BASE_URL });
  return new AzureOpenAI({
    ...common,
    endpoint: new URL(config.AI_STT_BASE_URL).origin,
    apiVersion: config.AI_STT_API_VERSION,
    deployment: config.AI_STT_MODEL,
  });
}

export async function transcribe(audio: Blob, signal?: AbortSignal): Promise<string> {
  const config = sttConfig();
  if (!config) throw new Error("stt_disabled");
  const client = sttClient(config);
  const res = await client.audio.transcriptions.create(
    {
      file: await toFile(audio, "rekaman.webm", { type: audio.type || "audio/webm" }),
      model: config.AI_STT_MODEL,
      language: "id",
      prompt: SLANG_PROMPT,
      response_format: "json",
    },
    { signal },
  );
  return res.text.trim().replace(/\s+/g, " ");
}
