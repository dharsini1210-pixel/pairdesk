const express = require("express");
const router = express.Router();

const WANDBOX_COMPILER_MAP = {
  javascript: ["nodejs-20.17.0", "nodejs-head"],
  typescript: ["typescript-5.6.2", "typescript-head"],
  python: ["cpython-3.12.16", "cpython-3.13.18", "cpython-3.11.18"],
  java: ["openjdk-jdk-21.0.3+9", "openjdk-head"],
  cpp: ["gcc-13.2.0", "gcc-head"],
};

router.post("/", async (req, res) => {
  try {
    const { language, code, stdin = "" } = req.body || {};
    const langKey = String(language || "").toLowerCase();
    const compilers = WANDBOX_COMPILER_MAP[langKey];

    if (!compilers) {
      return res.status(400).json({
        message: `Execution not supported for "${language}". Supported: JS, TS, Python, Java, C++.`,
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ message: "Code is empty." });
    }

    let lastStatus = 502;
    let lastErrorText = "";

    for (const compiler of compilers) {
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
        lastStatus = response.status;
        lastErrorText = await response.text().catch(() => "");
        continue;
      }

      const data = await response.json();
      const stdout = data?.program_output || "";
      const stderr = data?.compiler_error || data?.program_error || "";
      const exitCode = Number(data?.status ?? 0);

      // Wandbox container runtime failure (e.g., catatonit pid1 error) -> try next compiler
      if (/catatonit:.*failed to exec/i.test(stderr) || /Unknown compiler/i.test(stderr)) {
        lastErrorText = stderr;
        continue;
      }

      return res.json({
        compilerUsed: compiler,
        stdout,
        stderr,
        output: `${stdout}${stderr}` || "Program exited with no output.",
        code: exitCode,
      });
    }

    return res.status(502).json({
      message:
        lastErrorText.trim() ||
        `Code runner service unavailable (status ${lastStatus}).`,
    });
  } catch (err) {
    console.error("Run code error:", err);
    return res.status(500).json({ message: "Failed to execute code." });
  }
});

module.exports = router;