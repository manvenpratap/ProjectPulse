import express from "express";
import os from "os";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

function getLanUrls(port: number, protocol = "http"): string[] {
  const ifaces = os.networkInterfaces();
  const candidates: { name: string; address: string; score: number }[] = [];

  for (const [name, list] of Object.entries(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.internal || info.family !== "IPv4") continue;
      if (info.address.startsWith("169.254.")) continue;
      const lower = name.toLowerCase();
      let score = 0;
      if (lower.startsWith("en0") || lower.startsWith("wlan") || lower.startsWith("eth")) score += 4;
      if (info.address.startsWith("192.168.")) score += 2;
      else if (info.address.startsWith("10.")) score += 1;
      candidates.push({ name, address: info.address, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score || a.address.localeCompare(b.address));
  return Array.from(new Set(candidates.map((c) => `${protocol}://${c.address}:${port}`)));
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.disable("x-powered-by");

  // Security headers & smuggling/override header rejection
  app.use((req, res, next) => {
    const hasCl = req.headers["content-length"] !== undefined;
    const hasTe = req.headers["transfer-encoding"] !== undefined;
    if (
      (hasCl && hasTe) ||
      Array.isArray(req.headers["content-length"]) ||
      req.headers["x-host"] ||
      req.headers["x-original-url"] ||
      req.headers["x-rewrite-url"]
    ) {
      return res.status(400).json({ error: "Invalid request headers" });
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    if (req.path.startsWith("/api/")) {
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Vary", "Origin");
    }
    next();
  });

  app.use(express.json({ limit: "1mb", strict: true }));

  // Sliding-window peer-IP rate limiter for AI endpoint (15 req / 60s)
  const analyzeHits = new Map<string, number[]>();
  const ANALYZE_WINDOW_MS = 60_000;
  const ANALYZE_MAX_REQ = 15;
  function checkAnalyzeRateLimit(peerIp: string): boolean {
    const now = Date.now();
    const recent = (analyzeHits.get(peerIp) || []).filter((t) => now - t < ANALYZE_WINDOW_MS);
    if (recent.length >= ANALYZE_MAX_REQ) {
      analyzeHits.set(peerIp, recent);
      return false;
    }
    recent.push(now);
    analyzeHits.set(peerIp, recent);
    return true;
  }

  // Local LAN discovery for Mobile Safari QR launcher
  app.get("/api/network-info", (req, res) => {
    const proto = req.protocol === "https" ? "https" : "http";
    res.json({
      port: PORT,
      protocol: proto,
      lanUrls: getLanUrls(PORT, proto),
    });
  });

  // AI Analysis API
  app.post("/api/analyze", async (req, res) => {
    try {
      const peerIp = req.socket.remoteAddress || "unknown";
      if (!checkAnalyzeRateLimit(peerIp)) {
        return res.status(429).json({ error: "Rate limit exceeded. Please wait before requesting another analysis." });
      }
      const { state } = req.body || {};
      if (!state || typeof state !== "object" || !Array.isArray(state.tasks)) {
        return res.status(400).json({ error: "Invalid project state payload." });
      }
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "GEMINI_API_KEY is not configured on the server." });
      }

      const prompt = `
        Analyze this project management state and provide a high-level "Executive Pulse" summary (approx 150 words).
        Format as a professional report with:
        1. Overall Project Health
        2. Critical Risks (Overdue tasks, bugs)
        3. Strategic Recommendations
        
        Project Name: ${state.name}
        Tasks: ${state.tasks.length}
        Completed: ${state.tasks.filter((t: any) => t.status === 'Completed').length}
        Overdue: ${state.tasks.filter((t: any) => {
          const due = new Date(t.dueDate);
          return due < new Date() && t.status !== 'Completed';
        }).length}
        Defects: ${state.defects?.length || 0}
        Recent Actions: ${state.log?.slice(-5).map((l: any) => l.action + ' ' + l.taskName).join(', ') || 'No logs yet'}
        
        Respond in Markdown. Be concise, technical, and executive.
      `;

      const ai = new GoogleGenAI({ 
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });
      
      res.json({ text: response.text });
    } catch (error: any) {
      console.error("AI Analysis Error:", error);
      res.status(500).json({ error: error.message || "Failed to analyze project" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const lanUrls = getLanUrls(PORT);
    if (lanUrls.length > 0) {
      console.log(`Mobile Safari LAN URL(s): ${lanUrls.join(", ")}`);
    }
  });
}

startServer();
