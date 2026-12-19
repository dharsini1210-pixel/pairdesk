const express = require("express");
const router = express.Router();

const WANDBOX_COMPILER_MAP = {
  javascript: ["nodejs-20.17.0", "nodejs-head"],
  typescript: ["typescript-5.6.2", "typescript-head"],
  python: ["cpython-3.12.16", "cpython-3.13.18", "cpython-3.11.18"],
  java: ["openjdk-jdk-22+36", "openjdk-jdk-21.0.3+9", "openjdk-head"],
  cpp: ["gcc-13.2.0", "gcc-head"],
};

const WANDBOX_LANG_NAME = {
  javascript: "javascript",
  typescript: "typescript",
  python: "python",
  java: "java",
  cpp: "c++",
};

const PISTON_CONFIG_MAP = {
  java: { language: "java", version: "*", fileName: "Main.java" },
  python: { language: "python", version: "*", fileName: "main.py" },
  javascript: { language: "javascript", version: "*", fileName: "main.js" },
  typescript: { language: "typescript", version: "*", fileName: "main.ts" },
  cpp: { language: "c++", version: "*", fileName: "main.cpp" },
};

// Cache active Wandbox compilers in memory
let cachedWandboxList = null;

async function getActiveWandboxCompilers(langKey) {
  const staticList = WANDBOX_COMPILER_MAP[langKey] || [];
  try {
    if (!cachedWandboxList) {
      const res = await fetch("https://wandbox.org/api/list.json", {
        headers: { "User-Agent": "PairDesk/1.0" },
      });
      if (res.ok) {
        cachedWandboxList = await res.json();
      }
    }

    if (Array.isArray(cachedWandboxList)) {
      const targetLang = WANDBOX_LANG_NAME[langKey];
      const dynamicNames = cachedWandboxList
        .filter(
          (item) =>
            String(item?.language || "").toLowerCase() === targetLang &&
            item?.name
        )
        .map((item) => item.name);

      // Put dynamic active compilers first, then static fallbacks (deduplicated)
      return [...new Set([...dynamicNames.slice(0, 3), ...staticList])];
    }
  } catch {
    // Ignore list fetch error and use static list
  }
  return staticList;
}

async function runWithPiston(langKey, code, stdin = "") {
  const cfg = PISTON_CONFIG_MAP[langKey];
  if (!cfg) return null;

  const response = await fetch("https://emkc.org/api/v2/piston/execute", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "PairDesk/1.0",
    },
    body: JSON.stringify({
      language: cfg.language,
      version: cfg.version,
      files: [{ name: cfg.fileName, content: code }],
      stdin: String(stdin || ""),
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();
  const compileStderr = data?.compile?.stderr || "";
  const runStdout = data?.run?.stdout || "";
  const runStderr = data?.run?.stderr || "";
  const stderr = `${compileStderr}${runStderr}`;
  const exitCode = Number(data?.run?.code ?? data?.compile?.code ?? 0);

  return {
    compilerUsed: `piston-${cfg.language}`,
    stdout: runStdout,
    stderr,
    output: `${runStdout}${stderr}` || "Program exited with no output.",
    code: exitCode,
  };
}

router.post("/", async (req, res) => {
  try {
    const { language, code, stdin = "" } = req.body || {};
    const langKey = String(language || "").toLowerCase();

    if (!WANDBOX_COMPILER_MAP[langKey]) {
      return res.status(400).json({
        message: `Execution not supported for "${language}". Supported: JS, TS, Python, Java, C++.`,
      });
    }

    if (typeof code !== "string" || !code.trim()) {
      return res.status(400).json({ message: "Code is empty." });
    }

    const compilers = await getActiveWandboxCompilers(langKey);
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
      const stderr =
        data?.compiler_error || data?.program_error || data?.error || "";
      const exitCode = Number(data?.status ?? 0);

      // Runtime or compiler-not-found failure -> try next compiler / fallback
      if (
        /catatonit:.*failed to exec/i.test(stderr) ||
        /Unknown compiler/i.test(stderr)
      ) {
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

    const fallback = await runWithPiston(langKey, code, stdin).catch(
      () => null
    );
    if (fallback) {
      return res.json(fallback);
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