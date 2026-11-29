import { describe, it, expect, vi, beforeEach } from "vitest";
import { uploadDirectToS3, sha256Base64 } from "./directUpload";
import api from "@/utils/api";

vi.mock("@/utils/api", () => ({ default: { post: vi.fn() } }));

const mockPost = vi.mocked((api as unknown as { post: (...a: unknown[]) => unknown }).post);

// jsdom's Blob lacks arrayBuffer() (real browsers have it).
if (!Blob.prototype.arrayBuffer) {
  Blob.prototype.arrayBuffer = function (this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as ArrayBuffer);
      r.onerror = () => reject(r.error);
      r.readAsArrayBuffer(this);
    });
  };
}

describe("directUpload", () => {
  beforeEach(() => {
    mockPost.mockReset();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200 }));
  });

  it("sha256Base64 returns a 32-byte base64 digest", async () => {
    const digest = await sha256Base64(new Blob(["hello"]));
    expect(atob(digest)).toHaveLength(32);
  });

  it("requests a ticket, PUTs to S3 with the bare content type, then confirms", async () => {
    mockPost
      .mockResolvedValueOnce({
        data: {
          data: {
            ticket_id: "t1",
            upload_url: "https://s3.example/put",
            headers: { "Content-Type": "video/webm", "x-amz-checksum-sha256": "abc" },
          },
        },
      })
      .mockResolvedValueOnce({ data: {} });

    const blob = new Blob(["data"], { type: "video/webm;codecs=vp9,opus" });
    await uploadDirectToS3(blob, "/up", "/confirm", { kind: "video_chunk" });

    expect(mockPost).toHaveBeenNthCalledWith(
      1,
      "/up",
      expect.objectContaining({ size: 4, content_type: "video/webm", kind: "video_chunk" })
    );
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://s3.example/put");
    expect((init as RequestInit).method).toBe("PUT");
    expect(((init as RequestInit).body as Blob).type).toBe("video/webm");
    expect(mockPost).toHaveBeenNthCalledWith(2, "/confirm", {
      ticket_id: "t1",
      kind: "video_chunk",
    });
  });

  it("does not confirm when the S3 PUT fails", async () => {
    mockPost.mockResolvedValueOnce({
      data: { data: { ticket_id: "t1", upload_url: "u", headers: {} } },
    });
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 403 } as Response);
    await expect(
      uploadDirectToS3(new Blob(["x"], { type: "image/jpeg" }), "/up", "/c")
    ).rejects.toThrow("S3 upload failed: 403");
    expect(mockPost).toHaveBeenCalledTimes(1);
  });
});
