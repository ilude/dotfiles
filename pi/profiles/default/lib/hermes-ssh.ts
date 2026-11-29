import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const HERMES_PROMPT_BYTES = 16 * 1024;
export const HERMES_TIMEOUT_MS = 120_000;
const TARGET = /^(?:[A-Za-z0-9_][A-Za-z0-9_.-]*@)?[A-Za-z0-9][A-Za-z0-9_.-]*$/;
// This command is constant. Only stdin carries request text, including newlines
// and shell metacharacters. --query= also protects leading dashes from argparse.
const REMOTE_COMMAND = `/usr/bin/python3 -c 'import os,sys; prompt=sys.stdin.buffer.read().decode("utf-8"); os.execv("/usr/local/bin/hermes", ["hermes", "chat", "-Q", "--query="+prompt])'`;

export async function loadHermesSshTarget(agentDir: string): Promise<string> {
  let file: string;
  try {
    file = await readFile(join(agentDir, "hermes.local.json"), "utf8");
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      throw new Error("Hermes is not configured on this machine. See the hermes skill to set up hermes.local.json.");
    }
    throw new Error("Could not read the local Hermes configuration.");
  }
  let config: unknown;
  try {
    config = JSON.parse(file.replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Invalid hermes.local.json. Set sshTarget to an SSH alias or user@host.");
  }
  if (!config || typeof config !== "object" || !("sshTarget" in config) || Object.keys(config).length !== 1 ||
      typeof config.sshTarget !== "string" || !TARGET.test(config.sshTarget)) {
    throw new Error("Invalid hermes.local.json. Set sshTarget to an SSH alias or user@host.");
  }
  return config.sshTarget;
}

export async function askHermesOverSsh(target: string, prompt: string, signal?: AbortSignal): Promise<string> {
  if (!TARGET.test(target)) throw new Error("Invalid Hermes SSH target.");
  if (!prompt.trim() || prompt.includes("\0") || Buffer.byteLength(prompt) > HERMES_PROMPT_BYTES) {
    throw new Error("Hermes needs a nonblank prompt of at most 16 KiB of UTF-8, without NUL characters.");
  }
  const disconnected = "The remote run may have continued; do not retry automatically.";
  if (signal?.aborted) throw new Error("Hermes request cancelled before connecting.");
  const args = [
    "-T", "-x", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=10",
    "-o", "ConnectionAttempts=1", "-o", "ClearAllForwardings=yes", "-o", "ForwardAgent=no",
    "-o", "IdentityAgent=none", target, REMOTE_COMMAND,
  ];
  return new Promise((resolve, reject) => {
    const child = execFile("ssh", args, {
      encoding: "utf8", signal, timeout: HERMES_TIMEOUT_MS, maxBuffer: 64 * 1024, windowsHide: true,
    }, (error, stdout) => {
      if (error) {
        // Do not include subprocess diagnostics in the transcript. They can contain private data.
        const message = error.code === "ABORT_ERR" ? `Hermes request cancelled. ${disconnected}`
          : error.code === "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" ? `Hermes exceeded the output limit. ${disconnected}`
          : error.killed ? `No Hermes reply within 120 seconds. ${disconnected}`
          : error.code === "ENOENT" ? "OpenSSH (ssh) is not installed or is not on PATH."
          : error.code === 255 ? `Hermes SSH failed. Check the configured target, host key and noninteractive login. ${disconnected}`
          : `Hermes did not finish successfully (SSH exit ${typeof error.code === "number" ? error.code : "unknown"}).`;
        reject(new Error(message));
        return;
      }
      const reply = stdout.trimEnd();
      if (!reply.trim()) {
        reject(new Error("Hermes returned no reply."));
        return;
      }
      resolve(reply);
    });
    // A connection failure can close the input pipe before the write completes.
    // execFile's completion reports the actual transport error.
    child.stdin?.on("error", () => {});
    child.stdin?.end(prompt, "utf8");
  });
}
