const express = require("express");
const router = express.Router();

const PISTON_LANG_MAP = {
  javascript: { language: "javascript", version: "18.15.0" },
  typescript: { language: "typescript", version: "5.0.3" },
  python: { language: "python", version: "3.10.0" },
  java: { language: "java", version: "15.0.2" },
  cpp: { language: "c++", version: "10.2.0" },
};

router.post("/", async (req, res) => {
  try {
    const { language, code, stdin = "" } = req.body || {};
    const spec = PISTON_LANG_MAP[String(language || "").toLowerCase()];

    if (!spec) {
      return res.status(400).json({
        message: `Execution not supported for "${language}". Supported: JS, TS, Python, Java, C++.`,
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ message: "Code is empty." });
    }

    const response = await fetch("https://emkc.org/api/v2/piston/execute", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: spec.language,
        version: spec.version,
        files: [{ content: code }],
        stdin: String(stdin || ""),
      }),
    });

    if (!response.ok) {
      return res.status(502).json({ message: "Code runner service unavailable." });
    }

    const data = await response.json();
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