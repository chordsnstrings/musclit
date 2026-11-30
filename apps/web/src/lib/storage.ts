import "server-only";
import {
  CompleteMultipartUploadCommand, CreateBucketCommand, CreateMultipartUploadCommand, DeleteObjectCommand, GetObjectCommand,
  HeadBucketCommand, HeadObjectCommand, PutBucketCorsCommand, PutObjectCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export const PART_SIZE = 10 * 1024 * 1024; // 10 MB parts, 200 MB max -> at most 20 parts
export const MAX_BYTES = 200 * 1024 * 1024;
const bucket = process.env.S3_BUCKET ?? "musclit-media";

export const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT || undefined,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "" },
});

let ready: Promise<void> | null = null;
/** Dev convenience: create the bucket and its CORS rule if missing (production buckets come from Terraform). */
export function ensureBucket() {
  ready ??= (async () => {
    if (process.env.NODE_ENV === "production") return;
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    }
    await s3.send(new PutBucketCorsCommand({
      Bucket: bucket,
      CORSConfiguration: { CORSRules: [{ AllowedOrigins: ["*"], AllowedMethods: ["PUT", "GET"], AllowedHeaders: ["*"], ExposeHeaders: ["ETag"] }] },
    }));
  })();
  return ready;
}

export async function startMultipart(key: string, contentType: string, bytes: number) {
  await ensureBucket();
  const { UploadId } = await s3.send(new CreateMultipartUploadCommand({ Bucket: bucket, Key: key, ContentType: contentType }));
  const parts = Math.max(1, Math.ceil(bytes / PART_SIZE));
  const urls = await Promise.all(
    Array.from({ length: parts }, (_, i) =>
      getSignedUrl(s3, new UploadPartCommand({ Bucket: bucket, Key: key, UploadId, PartNumber: i + 1 }), { expiresIn: 3600 }),
    ),
  );
  return { uploadId: UploadId!, partSize: PART_SIZE, urls };
}

export async function completeMultipart(key: string, uploadId: string, parts: { partNumber: number; etag: string }[]) {
  await s3.send(new CompleteMultipartUploadCommand({
    Bucket: bucket, Key: key, UploadId: uploadId,
    MultipartUpload: { Parts: parts.sort((a, b) => a.partNumber - b.partNumber).map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })) },
  }));
}

/** A short-lived link to a private file. With a filename, the browser downloads it instead of playing it. */
export function signedGet(key: string, opts: { filename?: string; seconds?: number } = {}) {
  return getSignedUrl(s3, new GetObjectCommand({
    Bucket: bucket, Key: key,
    ...(opts.filename ? { ResponseContentDisposition: `attachment; filename="${opts.filename.replace(/[^\w.-]+/g, "-")}"` } : {}),
  }), { expiresIn: opts.seconds ?? 3600 });
}

export async function exists(key: string) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

export async function putObject(key: string, body: Buffer, contentType: string) {
  await ensureBucket();
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

export async function deleteObject(key: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => {});
}
