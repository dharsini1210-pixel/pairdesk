const express = require("express");
const router = express.Router();

const WANDBOX_COMPILER_MAP = {
  javascript: "nodejs-20.17.0",
  typescript: "typescript-5.6.2",
  python: "cpython-3.12.7",
  java: "openjdk-jdk-21.0.3+9",
  cpp: "gcc-13.2.0",
};

router.post("/", async (req, res) => {
  try {
    const { language, code, stdin = "" } = req.body || {};
    const langKey = String(language || "").toLowerCase();
    const compiler = WANDBOX_COMPILER_MAP[langKey];

    if (!compiler) {
      return res.status(400).json({
        message: `Execution not supported for "${language}". Supported: JS, TS, Python, Java, C++.`,
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ message: "Code is empty." });
    }

    const response = await fetch("https://wandbox.org/api/compile.json", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "PairDesk/1.0",
      },
      body: JSON.stringify({
        compiler,
        code,
        stdin: String(stdin || ""),
      }),
    });

    if (!response.ok) {
      return res.status(502).json({
        message: `Code runner service unavailable (status ${response.status}).`,
      });
    }

    const data = await response.json();
    const stdout = data?.program_output || "";
    const stderr = data?.compiler_error || data?.program_error || "";
    const exitCode = Number(data?.status ?? 0);

    return res.json({
      stdout,
      stderr,
      output: `${stdout}${stderr}` || "Program exited with no output.",
      code: exitCode,
    });
  } catch (err) {
    console.error("Run code error:", err);
    return res.status(500).json({ message: "Failed to execute code." });
  }
});

module.exports = router;