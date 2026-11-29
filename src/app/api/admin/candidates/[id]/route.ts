import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { deleteUploadedFile, saveUploadedImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.candidate.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  let hasNumber = false;
  let rawNumber: unknown = null;
  let hasName = false;
  let rawName: unknown = null;
  let hasDescription = false;
  let rawDescription: unknown = null;
  let photoFile: File | null = null;
  let removePhoto = false;

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json(
        { error: "Request multipart/form-data tidak valid." },
        { status: 400 }
      );
    }

    hasNumber = formData.has("number");
    rawNumber = formData.get("number");
    hasName = formData.has("name");
    rawName = formData.get("name");
    hasDescription = formData.has("description");
    rawDescription = formData.get("description");
    const photoEntry = formData.get("photo");
    if (photoEntry instanceof File && photoEntry.size > 0) {
      photoFile = photoEntry;
    }
    removePhoto = String(formData.get("removePhoto") ?? "") === "true";
  } else {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json(
        { error: "Payload JSON tidak valid." },
        { status: 400 }
      );
    }

    hasNumber = "number" in body;
    rawNumber = body.number;
    hasName = "name" in body;
    rawName = body.name;
    hasDescription = "description" in body;
    rawDescription = body.description;
    removePhoto = body.removePhoto === true;
  }

  const data: Prisma.CandidateUpdateInput = {};
  let uploadedPhotoPath: string | null = null;
  let requestedNumber: number | null = null;
  let shouldRemovePhoto = false;

  if (hasNumber) {
    const number =
      typeof rawNumber === "number"
        ? rawNumber
        : Number.parseInt(String(rawNumber ?? ""), 10);
    if (!Number.isInteger(number) || number <= 0) {
      return NextResponse.json(
        { error: "Nomor urut kandidat harus bilangan bulat lebih dari 0." },
        { status: 400 }
      );
    }
    data.number = number;
    requestedNumber = number;
  }

  if (hasName) {
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!name) {
      return NextResponse.json(
        { error: "Nama kandidat tidak boleh kosong." },
        { status: 400 }
      );
    }
    data.name = name;
  }

  if (hasDescription) {
    const description =
      typeof rawDescription === "string" ? rawDescription.trim() : "";
    data.description = description || null;
  }

  if (photoFile) {
    try {
      const saved = await saveUploadedImage("candidates", photoFile);
      uploadedPhotoPath = saved.relativePath;
      data.photoPath = saved.relativePath;
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Gagal mengunggah foto kandidat.",
        },
        { status: 400 }
      );
    }
  } else if (removePhoto) {
    data.photoPath = null;
    shouldRemovePhoto = true;
  }

  const updatedFields = Object.keys(data);
  if (updatedFields.length === 0) {
    return NextResponse.json(
      { error: "Tidak ada perubahan data kandidat." },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const candidate = await tx.candidate.update({
        where: { id },
        data,
      });

      await tx.auditLog.create({
        data: {
          actor: "admin",
          action: "UPDATE_CANDIDATE",
          targetId: candidate.id,
          metadata: {
            eventId: candidate.eventId,
            updatedFields,
          },
        },
      });

      return candidate;
    });

    if (
      existing.photoPath &&
      ((uploadedPhotoPath && uploadedPhotoPath !== existing.photoPath) ||
        shouldRemovePhoto)
    ) {
      await deleteUploadedFile(existing.photoPath);
    }

    return NextResponse.json({
      candidate: {
        ...updated,
        photoUrl: updated.photoPath ? `/api/files/${updated.photoPath}` : null,
      },
    });
  } catch (err) {
    if (uploadedPhotoPath) {
      await deleteUploadedFile(uploadedPhotoPath);
    }
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return NextResponse.json(
        {
          error: `Nomor urut ${requestedNumber ?? ""} sudah digunakan di event ini.`,
        },
        { status: 409 }
      );
    }
    console.error("PATCH /api/admin/candidates/[id] error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui profil kandidat." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const candidate = await prisma.candidate.findUnique({
    where: { id },
    include: {
      _count: { select: { ledgers: true } },
    },
  });

  if (!candidate) {
    return NextResponse.json(
      { error: "Kandidat tidak ditemukan." },
      { status: 404 }
    );
  }

  if (candidate._count.ledgers > 0) {
    return NextResponse.json(
      {
        error:
          "Kandidat sudah memiliki suara sah di VoteLedger dan tidak boleh dihapus.",
      },
      { status: 409 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.candidate.delete({ where: { id } });
    await tx.auditLog.create({
      data: {
        actor: "admin",
        action: "DELETE_CANDIDATE",
        targetId: id,
        metadata: { name: candidate.name, eventId: candidate.eventId },
      },
    });
  });

  await deleteUploadedFile(candidate.photoPath);

  return NextResponse.json({ ok: true });
}
