import { describe, expect, it, vi } from "vitest";
import {
  getTurnstileConfig,
  TURNSTILE_VERIFY_URL,
  verifyTurnstileToken,
} from "@/lib/turnstile";

describe("Cloudflare Turnstile Config", () => {
  it("returns disabled when neither key is set", () => {
    expect(getTurnstileConfig({})).toEqual({ status: "disabled" });
    expect(
      getTurnstileConfig({
        TURNSTILE_SITE_KEY: "   ",
        TURNSTILE_SECRET_KEY: "",
      })
    ).toEqual({ status: "disabled" });
  });

  it("returns misconfigured when only site key is set", () => {
    const res = getTurnstileConfig({ TURNSTILE_SITE_KEY: "1x00000000000000000000AA" });
    expect(res.status).toBe("misconfigured");
  });

  it("returns misconfigured when only secret key is set", () => {
    const res = getTurnstileConfig({
      TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
    });
    expect(res.status).toBe("misconfigured");
  });

  it("returns enabled when both keys are set", () => {
    const res = getTurnstileConfig({
      TURNSTILE_SITE_KEY: " site-key ",
      TURNSTILE_SECRET_KEY: " secret-key ",
    });
    expect(res).toEqual({
      status: "enabled",
      siteKey: "site-key",
      secretKey: "secret-key",
    });
  });

  it("supports NEXT_PUBLIC_TURNSTILE_SITE_KEY fallback", () => {
    const res = getTurnstileConfig({
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "public-site-key",
      TURNSTILE_SECRET_KEY: "secret-key",
    });
    expect(res).toEqual({
      status: "enabled",
      siteKey: "public-site-key",
      secretKey: "secret-key",
    });
  });
});

describe("Cloudflare Turnstile Token Verification", () => {
  const enabledEnv: NodeJS.ProcessEnv = {
    TURNSTILE_SITE_KEY: "site-key-123",
    TURNSTILE_SECRET_KEY: "secret-key-456",
  };

  it("skips verification when Turnstile is disabled", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const res = await verifyTurnstileToken({
      token: "",
      env: {},
      fetchImpl: fetchMock,
    });
    expect(res).toEqual({ ok: true, skipped: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns 500 when Turnstile is misconfigured", async () => {
    const res = await verifyTurnstileToken({
      token: "some-token",
      env: { TURNSTILE_SITE_KEY: "only-site-key" },
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(500);
    }
  });

  it("returns 400 when token is missing", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const res = await verifyTurnstileToken({
      token: "   ",
      env: enabledEnv,
      fetchImpl: fetchMock,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("verifies valid token and includes remoteip when available", async () => {
    let capturedUrl = "";
    let capturedBody = "";
    const fetchImpl: typeof fetch = async (input, init) => {
      capturedUrl = String(input);
      capturedBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    };

    const res = await verifyTurnstileToken({
      token: "valid-token",
      remoteIp: "203.0.113.10",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res).toEqual({ ok: true });
    expect(capturedUrl).toBe(TURNSTILE_VERIFY_URL);
    const params = new URLSearchParams(capturedBody);
    expect(params.get("secret")).toBe("secret-key-456");
    expect(params.get("response")).toBe("valid-token");
    expect(params.get("remoteip")).toBe("203.0.113.10");
  });

  it("omits remoteip when client IP is unknown", async () => {
    let capturedBody = "";
    const fetchImpl: typeof fetch = async (_input, init) => {
      capturedBody = String(init?.body ?? "");
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    };

    const res = await verifyTurnstileToken({
      token: "valid-token",
      remoteIp: "unknown",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res).toEqual({ ok: true });
    const params = new URLSearchParams(capturedBody);
    expect(params.has("remoteip")).toBe(false);
  });

  it("returns 400 on timeout-or-duplicate error code", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          "error-codes": ["timeout-or-duplicate"],
        }),
        { status: 200 }
      );

    const res = await verifyTurnstileToken({
      token: "used-token",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(400);
      expect(res.errorCodes).toEqual(["timeout-or-duplicate"]);
    }
  });

  it("returns 500 on invalid-input-secret error code", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          "error-codes": ["invalid-input-secret"],
        }),
        { status: 200 }
      );

    const res = await verifyTurnstileToken({
      token: "some-token",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(500);
      expect(res.errorCodes).toEqual(["invalid-input-secret"]);
    }
  });

  it("returns 400 on generic verification failure", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          "error-codes": ["invalid-input-response"],
        }),
        { status: 200 }
      );

    const res = await verifyTurnstileToken({
      token: "bad-token",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(400);
      expect(res.errorCodes).toEqual(["invalid-input-response"]);
    }
  });

  it("returns 503 when siteverify returns HTTP 500", async () => {
    const fetchImpl: typeof fetch = async () =>
      new Response("Internal Error", { status: 500 });

    const res = await verifyTurnstileToken({
      token: "some-token",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(503);
    }
  });

  it("returns 503 when network request fails", async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new Error("Network unreachable");
    };

    const res = await verifyTurnstileToken({
      token: "some-token",
      env: enabledEnv,
      fetchImpl,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.statusCode).toBe(503);
    }
  });
});
