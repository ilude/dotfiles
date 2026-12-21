import { access, realpath } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { samePlatformPath } from "../path-identity.ts";
import type { Analysis } from "./types.ts";

export const ROOT_GREP_REASON =
  "Recursive grep at the repository root also scans ignored dependencies and runtime logs. Use git grep for tracked files, the ignore-aware Grep tool, or a narrower directory.";

async function repositoryRoot(cwd: string): Promise<string | undefined> {
  for (let directory = resolve(cwd);;) {
    try {
      await access(resolve(directory, ".git"));
      return await realpath(directory);
    } catch (error) {
      if (!error || typeof error !== "object" || !("code" in error) || !["ENOENT", "ENOTDIR"].includes(String(error.code))) throw error;
    }
    const parent = dirname(directory);
    if (parent === directory) return undefined;
    directory = parent;
  }
}

export async function isRepoRootRecursiveGrep(analysis: Analysis): Promise<boolean> {
  for (const search of analysis.internal?.searches ?? []) {
    if (search.executable !== "grep") continue;
    const effect = analysis.effects.find(item => item.id === search.effectId);
    if (!effect || (effect.context.language !== "bash" && effect.context.language !== "powershell")) continue;
    const root = await repositoryRoot(effect.context.cwd);
    if (root && effect.targets.some(target => target.resolution === "static" && samePlatformPath(target.path, root))) return true;
  }
  return false;
}
