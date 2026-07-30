import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const DEFAULT_MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"]
]);

export const uploadRoot = resolve(process.env.MALL_UPLOAD_DIR || join(process.cwd(), "public", "uploads"));
export const uploadPublicPath = "/uploads";
export const uploadMaxBytes = Math.max(1, Number(process.env.MALL_UPLOAD_MAX_MB || 5)) * 1024 * 1024;

function readRequestBuffer(req, limitBytes = uploadMaxBytes) {
  return new Promise((resolveBuffer, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > limitBytes) {
        reject(new Error("UPLOAD_TOO_LARGE"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolveBuffer(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function parseMultipartFile(buffer, contentType = "") {
  const boundaryMatch = String(contentType || "").match(/boundary=([^;]+)/i);
  if (!boundaryMatch) {
    return null;
  }
  const boundary = Buffer.from(`--${boundaryMatch[1].replace(/^"|"$/g, "")}`);
  let cursor = buffer.indexOf(boundary);
  while (cursor >= 0) {
    let partStart = cursor + boundary.length;
    if (buffer.slice(partStart, partStart + 2).toString() === "--") break;
    if (buffer.slice(partStart, partStart + 2).toString() === "\r\n") partStart += 2;
    const next = buffer.indexOf(boundary, partStart);
    if (next < 0) break;
    let partEnd = next;
    if (buffer.slice(partEnd - 2, partEnd).toString() === "\r\n") partEnd -= 2;
    const headerEnd = buffer.indexOf(Buffer.from("\r\n\r\n"), partStart);
    if (headerEnd > partStart && headerEnd < partEnd) {
      const headerText = buffer.slice(partStart, headerEnd).toString("utf8");
      const filename = headerText.match(/filename="([^"]+)"/i)?.[1] || "";
      const name = headerText.match(/name="([^"]+)"/i)?.[1] || "";
      const mime = headerText.match(/content-type:\s*([^\r\n]+)/i)?.[1]?.trim() || "";
      if (filename && (!name || name === "file")) {
        return {
          filename,
          mime,
          data: buffer.slice(headerEnd + 4, partEnd)
        };
      }
    }
    cursor = next;
  }
  return null;
}

function resolveExtension({ filename = "", mime = "" }) {
  const fromMime = ALLOWED_MIME.get(String(mime || "").toLowerCase());
  if (fromMime) return fromMime;
  const fromName = extname(filename).toLowerCase();
  return [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(fromName) ? (fromName === ".jpeg" ? ".jpg" : fromName) : "";
}

export async function saveImageUpload(req) {
  const maxBytes = uploadMaxBytes || DEFAULT_MAX_BYTES;
  const buffer = await readRequestBuffer(req, maxBytes);
  const file = parseMultipartFile(buffer, req.headers["content-type"]);
  if (!file?.data?.length) {
    return { ok: false, code: "UPLOAD_FILE_MISSING", message: "请选择要上传的图片文件" };
  }
  if (file.data.length > maxBytes) {
    return { ok: false, code: "UPLOAD_TOO_LARGE", message: "图片大小超出限制" };
  }
  const ext = resolveExtension(file);
  if (!ext) {
    return { ok: false, code: "UPLOAD_TYPE_INVALID", message: "仅支持 jpg/png/webp/gif 图片" };
  }
  const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  const key = `images/${day}/${randomUUID()}${ext}`;
  const fullPath = join(uploadRoot, key);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, file.data);
  return {
    ok: true,
    key,
    url: `${uploadPublicPath}/${key}`,
    mime: file.mime || "",
    size: file.data.length
  };
}
