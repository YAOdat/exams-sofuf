import { NextResponse } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

const BUCKET = "exam-question-images";
const MAX_BYTES = 5 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

async function ensureQuestionImagesBucket(supabase: ReturnType<typeof createServerSupabase>): Promise<
  | { ok: true }
  | { ok: false; message: string }
> {
  const { data: buckets, error: listError } = await supabase.storage.listBuckets();

  if (listError) {
    return {
      ok: false,
      message: `Cannot access Storage (${listError.message}). Use SUPABASE_SERVICE_ROLE_KEY in .env.local (Dashboard → Settings → API) so uploads can manage buckets.`,
    };
  }

  const exists =
    buckets?.some((bucket) => bucket.id === BUCKET || bucket.name === BUCKET) ?? false;

  if (exists) {
    return { ok: true };
  }

  const { error: createError } = await supabase.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: [...ALLOWED_MIME_TYPES],
  });

  if (!createError) {
    return { ok: true };
  }

  const msgLower = createError.message.toLowerCase();
  if (msgLower.includes("already exists") || msgLower.includes("duplicate")) {
    return { ok: true };
  }

  return {
    ok: false,
    message: `Could not create bucket "${BUCKET}": ${createError.message}`,
  };
}

export async function POST(request: Request) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return NextResponse.json(
      {
        error:
          "Image upload requires SUPABASE_SERVICE_ROLE_KEY in .env.local so the server can create the bucket and upload files. Find it under Supabase → Project Settings → API (keep it secret, never expose to the browser).",
      },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const file = form.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Image must be 5MB or smaller" }, { status: 400 });
  }

  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return NextResponse.json({ error: "Use JPEG, PNG, WebP, or GIF" }, { status: 400 });
  }

  const supabase = createServerSupabase();

  const ensured = await ensureQuestionImagesBucket(supabase);
  if (!ensured.ok) {
    return NextResponse.json({ error: ensured.message }, { status: 503 });
  }

  const id =
    typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
  const path = `question-images/${id}.${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, buffer, {
    contentType: file.type,
    upsert: false,
  });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

  return NextResponse.json({ url: data.publicUrl });
}
