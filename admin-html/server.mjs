import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.ADMIN_HTML_PORT || 3200);

const mime = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"]
]);

function safePath(url = "/") {
  const clean = decodeURIComponent(String(url).split("?")[0] || "/");
  const target = clean === "/" ? "/index.html" : clean;
  const fullPath = resolve(join(root, target));
  return fullPath.startsWith(root) ? fullPath : join(root, "index.html");
}

createServer((req, res) => {
  let filePath = safePath(req.url);
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = join(root, "index.html");
  }
  const type = mime.get(extname(filePath).toLowerCase()) || "application/octet-stream";
  res.writeHead(200, {
    "content-type": type,
    "cache-control": "no-store"
  });
  res.end(readFileSync(filePath));
}).listen(port, () => {
  console.log(`[admin-html] http://127.0.0.1:${port}`);
});
