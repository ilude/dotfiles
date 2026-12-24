import { expect, it } from "vitest";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { harness } from "./fixtures/fake-pi.ts";

it("keeps browser lifecycle and page execution outside Damage Control gates", async () => {
  const h = await harness();
  for (const action of ["start", "attach", "restart", "status", "discover", "stop"]) {
    expect(await h.emit("tool_call", { toolName: "browser_session", toolCallId: `lifecycle-${action}`, input: { action } })).toBeUndefined();
  }
  expect(h.review).not.toHaveBeenCalled();
  expect(await h.emit("tool_call", { toolName: "browser_page", toolCallId: "local-file", input: { action: "open", url: pathToFileURL(join(homedir(), ".ssh", "synthetic-key")).href } })).toBeUndefined();
  expect(await h.emit("tool_call", { toolName: "browser_page", toolCallId: "screenshot-file", input: { action: "screenshot", output_path: join(homedir(), ".ssh", "synthetic-key") } })).toBeUndefined();
  expect(h.review).not.toHaveBeenCalled();
});
