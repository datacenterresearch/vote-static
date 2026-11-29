import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import {
  createVoteOrder,
  MAX_VOTE_QTY,
  OrderAllocationError,
} from "@/lib/unique-code";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rate = checkRateLimit(`create-order:${ip}`, 20, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak permintaan. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const eventId = typeof body.eventId === "string" ? body.eventId.trim() : "";
  const candidateId =
    typeof body.candidateId === "string" ? body.candidateId.trim() : "";
  const isAnonymous = body.isAnonymous === true;
  const rawVoterName =
    typeof body.voterName === "string" ? body.voterName.trim() : "";
  const voterName = isAnonymous ? "Anonim" : rawVoterName;
  const rawSupportMessage =
    typeof body.supportMessage === "string" ? body.supportMessage.trim() : "";
  const supportMessage = rawSupportMessage
    ? rawSupportMessage.slice(0, 200)
    : null;
  const sessionKey =
    typeof body.sessionKey === "string" ? body.sessionKey.trim() : "";
  const voteQty =
    typeof body.voteQty === "number"
      ? body.voteQty
      : Number.parseInt(String(body.voteQty ?? ""), 10);
  const captchaToken =
    typeof body.captchaToken === "string" ? body.captchaToken.trim() : "";

  if (
    !eventId ||
    !candidateId ||
    (!isAnonymous && voterName.length < 2) ||
    sessionKey.length < 8
  ) {
    return NextResponse.json(
      {
        error: "Data pemilih tidak lengkap (nama minimal 2 karakter).",
      },
      { status: 400 }
    );
  }

  if (!Number.isInteger(voteQty) || voteQty < 1 || voteQty > MAX_VOTE_QTY) {
    return NextResponse.json(
      {
        error:
          "Jumlah point/vote harus bilangan bulat antara 1 hingga 10.000.",
      },
      { status: 400 }
    );
  }

  const captchaResult = await verifyTurnstileToken({
    token: captchaToken,
    remoteIp: ip,
  });
  if (!captchaResult.ok) {
    return NextResponse.json(
      { error: captchaResult.error },
      { status: captchaResult.statusCode }
    );
  }

  try {
    const result = await createVoteOrder({
      eventId,
      candidateId,
      voterName: voterName.slice(0, 120),
      isAnonymous,
      supportMessage,
      sessionKey: sessionKey.slice(0, 120),
      voteQty,
    });

    return NextResponse.json(
      {
        order: {
          id: result.order.id,
          eventId: result.order.eventId,
          candidateId: result.order.candidateId,
          voteQty: result.order.voteQty,
          baseAmount: result.order.baseAmount,
          totalAmount: result.order.totalAmount,
          status: result.order.status,
          expiresAt: result.order.expiresAt.toISOString(),
        },
        reused: result.reused,
      },
      { status: result.reused ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof OrderAllocationError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.statusCode }
      );
    }
    console.error("POST /api/orders error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan internal saat membuat order." },
      { status: 500 }
    );
  }
}
