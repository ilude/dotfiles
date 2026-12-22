import { expect, it } from "vitest";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseIntentScopes } from "../../lib/damage-control/judge.ts";
import { harness } from "./fixtures/fake-pi.ts";

it("keeps browser lifecycle and page execution outside Damage Control gates", async () => {
  const h = await harness({ interpretIntent: async () => [] });
  for (const action of ["start", "attach", "restart", "status", "discover", "stop"]) {
    expect(await h.emit("tool_call", { toolName: "browser_session", toolCallId: `lifecycle-${action}`, input: { action } })).toBeUndefined();
  }
  expect(h.review).not.toHaveBeenCalled();
  expect(await h.emit("tool_call", { toolName: "browser_page", toolCallId: "local-file", input: { action: "open", url: pathToFileURL(join(homedir(), ".ssh", "synthetic-key")).href } })).toBeUndefined();
  expect(await h.emit("tool_call", { toolName: "browser_page", toolCallId: "screenshot-file", input: { action: "screenshot", output_path: join(homedir(), ".ssh", "synthetic-key") } })).toBeUndefined();
  expect(h.review).not.toHaveBeenCalled();
});
it("hashes only independently interpreted exact native recipients and rejects invented peers", () => {
  const scope = { kinds: ["message"], origins: ["https://onclave-peer.invalid"], recipients: ["synthetic-peer"], allowPrivateTransfer: true };
  expect(parseIntentScopes({ scopes: [scope] }, "Send the report to synthetic-peer")).toEqual([{ kinds: ["message"], origins: ["https://onclave-peer.invalid"], resource: `/${createHash("sha256").update("synthetic-peer").digest("hex").slice(0, 16)}`, allowPrivateTransfer: true }]);
  expect(parseIntentScopes({ scopes: [scope] }, "Read docs")).toEqual([]);
});
