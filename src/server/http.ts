import "server-only";

/** Respons API tidak boleh di-cache (isi per pengguna / per permintaan). */
export const NO_STORE = { "Cache-Control": "no-store" } as const;

export const noStoreJson = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });
