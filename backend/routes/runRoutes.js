const express = require("express");
const router = express.Router();

const PISTON_BASE =
  process.env.PISTON_API_URL || "https://emkc.org/api/v2/piston";

const LANG_ALIASES = {
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  java: "java",
  cpp: "c++",
  "c++": "c++",
};

let cachedRuntimes = null;
let cacheExpiry = 0;

async function getPistonVersion(langName) {
  const now = Date.now();
  if (!cachedRuntimes || now > cacheExpiry) {
    const res = await fetch(`${PISTON_BASE}/runtimes`, {
      headers: { "User-Agent": "PairDesk/1.0" },
    });
    if (res.ok) {
      cachedRuntimes = await res.json();
      cacheExpiry = now + 10 * 60 * 1000;
    }
  }
  const match = Array.isArray(cachedRuntimes)
    ? cachedRuntimes.find(
        (r) => r.language === langName || (r.aliases && r.aliases.includes(langName))
      )
    : null;
  return match?.version || "*";
}

router.post("/", async (req, res) => {
  try {
    const { language, code, stdin = "" } = req.body || {};
    const langName = LANG_ALIASES[String(language || "").toLowerCase()];

    if (!langName) {
      return res.status(400).json({
        message: `Execution not supported for "${language}". Supported: JS, TS, Python, Java, C++.`,
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ message: "Code is empty." });
    }

    const version = await getPistonVersion(langName);

    const response = await fetch(`${PISTON_BASE}/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "PairDesk/1.0",
      },
      body: JSON.stringify({
        language: langName,
        version,
        files: [{ content: code }],
        stdin: String(stdin || ""),
      }),
    });

    const rawText = await response.text();
    let data = null;
    try {
      data = JSON.parse(rawText);
    } catch {
      data = null;
    }

    if (!response.ok) {
      console.error("Piston execute failed:", response.status, rawText);
      return res.status(502).json({
        message:
          data?.message ||
          `Code runner service unavailable (status ${response.status}).`,
      });
    }

    const run = data?.run || {};

    return res.json({
      stdout: run.stdout || "",
      stderr: run.stderr || "",
      output: run.output || `${run.stdout || ""}${run.stderr || ""}`,
      code: run.code ?? 0,
    });
  } catch (err) {
    console.error("Run code error:", err);
    return res.status(500).json({ message: "Failed to execute code." });
  }
});

module.exports = router;