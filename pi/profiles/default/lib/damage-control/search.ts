const scopeValues = new Set(["-g", "--glob", "--iglob", "-t", "--type", "-T", "--type-not", "--type-add", "--type-clear", "--max-depth", "--max-filesize"]);
const dataValues = new Set(["-e", "--regexp", "-f", "--file", "-A", "-B", "-C", "--context", "-m", "--max-count", "-j", "--threads", "--encoding", "--engine", "--color", "--colors", "--replace"]);
export type SearchArgument = { known: true; value: string } | { known: false; expression: string; reason: string };

export function parseSearchArguments(executable: "grep" | "rg", args: readonly SearchArgument[]) {
  const files: SearchArgument[] = [];
  const patternFiles: SearchArgument[] = [];
  const metadataOnly = executable === "rg" && args.some(item => item.known && item.value === "--files");
  let recursive = false;
  let hasPattern = metadataOnly;
  let unresolvedPattern: SearchArgument | undefined;
  let literal = false;
  for (let i = 0; i < args.length; i++) {
    const item = args[i];
    if (!item.known) {
      if (!hasPattern) { hasPattern = true; unresolvedPattern = item; } else files.push(item);
      continue;
    }
    const arg = item.value;
    if (arg === "--" && !literal) { literal = true; continue; }
    if (literal || !arg.startsWith("-")) {
      if (!hasPattern) hasPattern = true; else files.push(item);
      continue;
    }
    const key = arg.split("=", 1)[0];
    if (scopeValues.has(key) || dataValues.has(key) || key === "--ignore-file" || key === "--pre") {
      const value: SearchArgument | undefined = arg.includes("=") ? { known: true, value: arg.slice(arg.indexOf("=") + 1) } : args[++i];
      if (key === "-e" || key === "--regexp") {
        hasPattern = true;
        if (!value?.known) unresolvedPattern = value;
      } else if (key === "-f" || key === "--file") {
        hasPattern = true;
        patternFiles.push(value ?? { known: false, expression: "<missing>", reason: `${executable} pattern file is missing` });
      }
    } else if (/^-[gtT].+/.test(arg)) continue;
    else if (/^-[ef].+/.test(arg)) {
      hasPattern = true;
      if (arg[1] === "f") patternFiles.push({ known: true, value: arg.slice(2) });
    } else if (executable === "grep" && (arg === "--recursive" || arg === "--dereference-recursive" || /^-[^-]*[rR]/.test(arg))) {
      recursive = true;
    }
  }
  return { files, patternFiles, metadataOnly, recursive, hasPattern, unresolvedPattern };
}
