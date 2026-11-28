// @vitest-environment node
import { afterEach, expect, test, vi } from "vitest";
import { sttConfig, transcribe } from "./transcribe";

afterEach(() => vi.unstubAllEnvs());

test("mati kecuali AI_STT_ENABLED=true dan env valid (FR 7: input teks tetap jalan)", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(sttConfig()).toBeNull();
  vi.stubEnv("AI_STT_ENABLED", "true");
  vi.stubEnv("AI_STT_BASE_URL", "bukan-url");
  vi.stubEnv("AI_STT_MODEL", "Systran/faster-whisper-small");
  expect(sttConfig()).toBeNull();
  vi.stubEnv("AI_STT_BASE_URL", "http://localhost:8000/v1");
  expect(sttConfig()).toEqual({ AI_STT_BASE_URL: "http://localhost:8000/v1", AI_STT_MODEL: "Systran/faster-whisper-small", AI_STT_API_KEY: "none" });
});

// Rekam request yang benar-benar dikirim SDK, tanpa jaringan.
function captureFetch() {
  const calls: { url: string; apiKey: string | null; auth: string | null }[] = [];
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    // SDK memanggil fetch("data:,") untuk mengecek dukungan FormData; teruskan ke fetch asli.
    if (String(input).startsWith("data:")) return realFetch(input, init);
    const h = new Headers(init?.headers);
    calls.push({ url: String(input), apiKey: h.get("api-key"), auth: h.get("authorization") });
    return new Response(JSON.stringify({ text: "  makan siang  25 ribu " }), { headers: { "content-type": "application/json" } });
  }));
  return calls;
}
const audio = () => new Blob([new Uint8Array(10)], { type: "audio/webm" });

test("Speaches/OpenAI: tanpa AI_STT_API_VERSION → rute v1 dari baseURL, Bearer", async () => {
  vi.stubEnv("AI_STT_ENABLED", "true");
  vi.stubEnv("AI_STT_BASE_URL", "http://localhost:8000/v1");
  vi.stubEnv("AI_STT_MODEL", "Systran/faster-whisper-small");
  const calls = captureFetch();
  expect(await transcribe(audio())).toBe("makan siang 25 ribu");
  expect(calls[0].url).toBe("http://localhost:8000/v1/audio/transcriptions");
  expect(calls[0].auth).toBe("Bearer none");
  vi.unstubAllGlobals();
});

test("Azure: AI_STT_API_VERSION → rute per-deployment ?api-version, header api-key, path /openai/v1 diabaikan", async () => {
  vi.stubEnv("AI_STT_ENABLED", "true");
  vi.stubEnv("AI_STT_BASE_URL", "https://centsible.openai.azure.com/openai/v1/");
  vi.stubEnv("AI_STT_MODEL", "stt");
  vi.stubEnv("AI_STT_API_KEY", "kunci-azure");
  vi.stubEnv("AI_STT_API_VERSION", "2024-10-21");
  const calls = captureFetch();
  expect(await transcribe(audio())).toBe("makan siang 25 ribu");
  expect(calls[0].url).toBe("https://centsible.openai.azure.com/openai/deployments/stt/audio/transcriptions?api-version=2024-10-21");
  expect(calls[0].apiKey).toBe("kunci-azure");
  vi.unstubAllGlobals();
});

test("AI_STT_API_VERSION bukan format tanggal → fitur suara mati", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("AI_STT_ENABLED", "true");
  vi.stubEnv("AI_STT_BASE_URL", "https://centsible.openai.azure.com/");
  vi.stubEnv("AI_STT_MODEL", "stt");
  vi.stubEnv("AI_STT_API_VERSION", "latest");
  expect(sttConfig()).toBeNull();
});
