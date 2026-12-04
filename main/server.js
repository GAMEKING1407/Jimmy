
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const port = 5500;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATABASE_PATH = path.join(__dirname, "main", "database.json");
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ogg": "audio/ogg",
  ".wasm": "application/wasm",
};

function readDatabase() {
  try {
    if (!fs.existsSync(dbPath)) return {};

    const data = fs.readFileSync(dbPath, "utf8");
    const parsed = JSON.parse(data || "{}");

    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : {};
  } catch (error) {
    console.error("Database read error:", error);
    return {};
  }
}

function writeDatabase(data) {
  fs.writeFileSync(
    dbPath,
    JSON.stringify(data, null, 2),
    "utf8"
  );
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });

  res.end(JSON.stringify(data));
}

function handlePlayCount(req, res) {
  if (req.method === "GET") {
    sendJSON(res, 200, readDatabase());
    return;
  }

  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    sendJSON(res, 405, {
      success: false,
      error: "Method not allowed",
    });
    return;
  }

  let body = "";

  req.on("data", (chunk) => {
    body += chunk.toString();

    if (body.length > 10000) {
      req.destroy();
    }
  });

  req.on("end", () => {
    try {
      const { gameKey } = JSON.parse(body);

      if (
        typeof gameKey !== "string" ||
        !gameKey.trim() ||
        gameKey.length > 200 ||
        ["__proto__", "constructor", "prototype"].includes(gameKey)
      ) {
        throw new Error("Invalid gameKey");
      }

      const db = readDatabase();

      db[gameKey] = (Number(db[gameKey]) || 0) + 1;

      writeDatabase(db);

      sendJSON(res, 200, {
        success: true,
        counts: db,
      });
    } catch (error) {
      sendJSON(res, 400, {
        success: false,
        error: error.message,
      });
    }
  });
}

function serveFile(req, res, pathname) {
  let decodedPath;

  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }

  if (decodedPath === "/") {
    decodedPath = "/index.svg";
  }

  const filePath = path.resolve(
    __dirname,
    "." + decodedPath
  );

  if (
    filePath !== __dirname &&
    !filePath.startsWith(__dirname + path.sep)
  ) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      const status = error.code === "ENOENT" ? 404 : 500;

      res.writeHead(status, {
        "Content-Type": "text/plain; charset=utf-8",
      });

      res.end(
        status === 404
          ? "404 Not Found"
          : "Internal Server Error"
      );

      return;
    }

    const extname = path.extname(filePath).toLowerCase();

    res.writeHead(200, {
      "Content-Type":
        MIME_TYPES[extname] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });

    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  let pathname;

  try {
    pathname = new URL(
      req.url,
      `http://${req.headers.host || "localhost"}`
    ).pathname;
  } catch {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }

  if (pathname === "/api/play-count") {
    handlePlayCount(req, res);
    return;
  }

  if (req.method !== "GET") {
    res.writeHead(405, { Allow: "GET" });
    res.end("Method Not Allowed");
    return;
  }

  serveFile(req, res, pathname);
});

server.listen(port, () => {
  console.log(`Jimmy Games running at http://localhost:${port}`);
});
