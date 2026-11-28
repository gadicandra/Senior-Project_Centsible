// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { NextRequest } from "next/server";
import { createClient } from "@/server/supabase/server";
import { GET as callback } from "./route";
import { GET as confirm } from "../confirm/route";

// Header asli dibaca requestOrigin() lewat next/headers; tiru seperti di balik Caddy.
const hdrs = new Map<string, string>();
vi.mock("next/headers", () => ({ headers: async () => ({ get: (k: string) => hdrs.get(k.toLowerCase()) ?? null }) }));
vi.mock("@/server/supabase/server", () => ({ createClient: vi.fn() }));

const auth = { exchangeCodeForSession: vi.fn(), verifyOtp: vi.fn() };
// Di balik reverse proxy, URL request berisi alamat bind server, bukan domain publik.
const viaProxy = (path: string) => new NextRequest(`https://0.0.0.0:3000${path}`);

beforeEach(() => {
  vi.clearAllMocks();
  hdrs.clear();
  hdrs.set("x-forwarded-host", "centsible-ga.japaneast.cloudapp.azure.com");
  hdrs.set("x-forwarded-proto", "https");
  vi.mocked(createClient).mockResolvedValue({ auth } as never);
});

test("callback OAuth: redirect ke domain publik (bukan 0.0.0.0) dan hanya path internal", async () => {
  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: null });
  let res = await callback(viaProxy("/auth/callback?code=abc&next=/ringkasan"));
  expect(res.headers.get("location")).toBe("https://centsible-ga.japaneast.cloudapp.azure.com/ringkasan");

  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: { message: "x" } });
  res = await callback(viaProxy("/auth/callback?code=abc&next=//jahat.example"));
  expect(res.headers.get("location")).toBe("https://centsible-ga.japaneast.cloudapp.azure.com/login?error=oauth");

  res = await callback(viaProxy("/auth/callback"));
  expect(res.headers.get("location")).toBe("https://centsible-ga.japaneast.cloudapp.azure.com/login?error=oauth");
});

test("confirm email: redirect ke domain publik", async () => {
  auth.verifyOtp.mockResolvedValueOnce({ error: null });
  let res = await confirm(viaProxy("/auth/confirm?token_hash=t&type=email&next=/"));
  expect(res.headers.get("location")).toBe("https://centsible-ga.japaneast.cloudapp.azure.com/");

  res = await confirm(viaProxy("/auth/confirm"));
  expect(res.headers.get("location")).toBe("https://centsible-ga.japaneast.cloudapp.azure.com/login?error=link");
});
