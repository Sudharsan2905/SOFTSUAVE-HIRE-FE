import api from "@/utils/api";

interface Ticket {
  ticket_id: string;
  upload_url: string;
  headers: Record<string, string>;
}

/** Base64-encoded SHA-256 digest (the format S3's x-amz-checksum-sha256 expects). */
export async function sha256Base64(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  let bin = "";
  new Uint8Array(digest).forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
}

/**
 * Upload a blob straight to S3 via a single-use pre-signed URL, so the bytes never pass
 * through the API servers. `uploadUrlEndpoint` issues the ticket; `confirmEndpoint`
 * finalises it (the API re-verifies size + checksum and stores the SHA-256).
 */
export async function uploadDirectToS3(
  blob: Blob,
  uploadUrlEndpoint: string,
  confirmEndpoint: string,
  extra: Record<string, unknown> = {}
): Promise<void> {
  const sha256 = await sha256Base64(blob);
  // MediaRecorder types carry codec params ("video/webm;codecs=vp9"); S3 and the API
  // validate the bare media type.
  const contentType = blob.type.split(";")[0].trim();
  const { data } = await api.post(uploadUrlEndpoint, {
    size: blob.size,
    content_type: contentType,
    sha256,
    ...extra,
  });
  const ticket = data.data as Ticket;

  const put = await fetch(ticket.upload_url, {
    method: "PUT",
    headers: ticket.headers,
    body: blob.type === contentType ? blob : new Blob([blob], { type: contentType }),
  });
  if (!put.ok) throw new Error(`S3 upload failed: ${put.status}`);

  await api.post(confirmEndpoint, {
    ticket_id: ticket.ticket_id,
    ...(extra.kind ? { kind: extra.kind } : {}),
  });
}
