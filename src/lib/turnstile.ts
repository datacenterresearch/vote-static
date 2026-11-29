export const TURNSTILE_VERIFY_URL =
  "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const DEFAULT_TIMEOUT_MS = 8_000;

export type TurnstileConfigState =
  | { status: "disabled" }
  | { status: "misconfigured"; message: string }
  | { status: "enabled"; siteKey: string; secretKey: string };

export type TurnstileVerifyResult =
  | { ok: true; skipped?: boolean }
  | {
      ok: false;
      statusCode: 400 | 500 | 503;
      error: string;
      errorCodes?: string[];
    };

interface TurnstileSiteverifyResponse {
  success?: boolean;
  "error-codes"?: unknown;
}

export function getTurnstileSiteKey(
  env: NodeJS.ProcessEnv = process.env
): string {
  return (
    env.TURNSTILE_SITE_KEY ||
    env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
    ""
  ).trim();
}

export function getTurnstileSecretKey(
  env: NodeJS.ProcessEnv = process.env
): string {
  return (env.TURNSTILE_SECRET_KEY || "").trim();
}

export function getTurnstileConfig(
  env: NodeJS.ProcessEnv = process.env
): TurnstileConfigState {
  const siteKey = getTurnstileSiteKey(env);
  const secretKey = getTurnstileSecretKey(env);

  if (!siteKey && !secretKey) {
    return { status: "disabled" };
  }

  if (!siteKey || !secretKey) {
    return {
      status: "misconfigured",
      message:
        "Konfigurasi CAPTCHA (Cloudflare Turnstile) belum lengkap di server.",
    };
  }

  return { status: "enabled", siteKey, secretKey };
}

/**
 * Verifies a Cloudflare Turnstile token against Cloudflare's siteverify endpoint.
 */
export async function verifyTurnstileToken(params: {
  token: string;
  remoteIp?: string;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): Promise<TurnstileVerifyResult> {
  const config = getTurnstileConfig(params.env);

  if (config.status === "disabled") {
    return { ok: true, skipped: true };
  }

  if (config.status === "misconfigured") {
    return { ok: false, statusCode: 500, error: config.message };
  }

  const trimmedToken = params.token.trim();
  if (!trimmedToken || trimmedToken.length > 2048) {
    return {
      ok: false,
      statusCode: 400,
      error: "Harap selesaikan verifikasi keamanan (CAPTCHA) terlebih dahulu.",
    };
  }

  const formData = new URLSearchParams({
    secret: config.secretKey,
    response: trimmedToken,
  });

  const remoteIp = params.remoteIp?.trim();
  if (remoteIp && remoteIp !== "unknown") {
    formData.set("remoteip", remoteIp);
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const timeoutMs = params.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData.toString(),
      signal: controller.signal,
    });

    if (!res.ok) {
      return {
        ok: false,
        statusCode: 503,
        error:
          "Layanan verifikasi CAPTCHA sedang tidak tersedia. Silakan coba lagi.",
      };
    }

    const data = (await res.json()) as TurnstileSiteverifyResponse;
    if (data.success === true) {
      return { ok: true };
    }

    const rawErrorCodes = data["error-codes"];
    const errorCodes = Array.isArray(rawErrorCodes)
      ? rawErrorCodes.filter((code): code is string => typeof code === "string")
      : [];

    if (
      errorCodes.includes("invalid-input-secret") ||
      errorCodes.includes("missing-input-secret")
    ) {
      return {
        ok: false,
        statusCode: 500,
        error: "Konfigurasi CAPTCHA server tidak valid. Hubungi panitia.",
        errorCodes,
      };
    }

    if (errorCodes.includes("timeout-or-duplicate")) {
      return {
        ok: false,
        statusCode: 400,
        error:
          "Verifikasi CAPTCHA sudah kadaluarsa atau sudah digunakan. Silakan verifikasi ulang.",
        errorCodes,
      };
    }

    return {
      ok: false,
      statusCode: 400,
      error: "Verifikasi CAPTCHA gagal. Silakan coba lagi.",
      errorCodes,
    };
  } catch {
    return {
      ok: false,
      statusCode: 503,
      error: "Gagal menghubungi layanan verifikasi CAPTCHA. Silakan coba lagi.",
    };
  } finally {
    clearTimeout(timer);
  }
}
