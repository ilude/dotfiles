/** Redaction for local executor metadata before exporting effect evidence.
 * This does not retroactively erase native inputs.
 */
export function redactBrowserMetadata(text: string, protectedValues: readonly string[] = []): string {
  let result = text;
  for (const value of protectedValues) if (value) result = result.split(value).join("[REDACTED]");
  return result.replace(/https?:\/\/[^\s<>"']+/g, value => {
    try { const url = new URL(value); return `${url.origin}${url.pathname}`; } catch { return "[REDACTED URL]"; }
  }).slice(0, 2048);
}
