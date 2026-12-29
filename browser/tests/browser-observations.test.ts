import { describe, expect, it } from "vitest";
import { browserTextExpression, projectBrowserText } from "../core/browser-observations.js";
import { browserDom } from "./helpers/browser-dom.js";

describe("browser observation projections", () => {
  it("retains ordinary password/token documentation, nonsecret queries and selectors; replaces known raw/encoded secrets", () => {
    const secret = 'synthetic +/"secret';
    const result = projectBrowserText(`Password token documentation #password https://docs.example/?topic=token ${secret} ${encodeURIComponent(secret)} ${JSON.stringify(secret).slice(1, -1)} https://user:pass@example.test/`, [secret]);
    expect(result).toContain("Password token documentation #password https://docs.example/?topic=token");
    expect(result).not.toContain(secret); expect(result).not.toContain(encodeURIComponent(secret)); expect(result).not.toContain("user:pass");
  });
  it("projects labels and useful links but never text/select/input values", () => {
    const dom = browserDom('<label for="password">Password</label><input id="password" value="hidden-secret"><textarea>textarea-secret</textarea><select><option>select-secret</option></select><div contenteditable>editable-secret</div><a href="https://docs.example/?topic=token">Token documentation</a>');
    const text = dom.evaluate(browserTextExpression()) as string;
    expect(text).toContain('"name":"Password"'); expect(text).toContain('"selector":"#password"'); expect(text).toContain("?topic=token"); expect(text).toContain("Token documentation");
    for (const secret of ["hidden-secret", "textarea-secret", "select-secret", "editable-secret"]) expect(text).not.toContain(secret);
  });
  it("emits distinct refs for duplicate and shadow controls without projecting form values", () => {
    const dom = browserDom('<button>Same</button><div id="host"><button id="slotted">Through slot</button></div>');
    dom.window.document.querySelector('#host')!.attachShadow({ mode: 'open' }).innerHTML = '<button>Same</button><input value="shadow-hidden-value"><slot></slot>';
    const text = dom.evaluate(browserTextExpression(undefined, '0123456789abcdef')) as string;
    const records = text.split('\n').filter(line => line.startsWith('[control] ')).map(line => JSON.parse(line.slice(10)));
    expect(records).toHaveLength(4);
    expect(records[0]).toMatchObject({ name: 'Same', ref: '0123456789abcdef:0' });
    expect(records[1]).toMatchObject({ name: 'Same', selector: null, ref: '0123456789abcdef:1' });
    expect(records[2]).toMatchObject({ tag: 'input', selector: null });
    expect(records[3]).toMatchObject({ name: 'Through slot', selector: '#slotted', ref: '0123456789abcdef:3' });
    expect(text).not.toContain('shadow-hidden-value');
  });
  it.each([undefined, "#arizona", "#virginia"])("projects listbox resource options and unique selectors with subtree %s", selector => {
    const apps = ["Edge", "Logoff", "Outlook", "Teams", "Army Desktop"];
    const regions = ["arizona", "virginia"];
    const dom = browserDom(regions.map(region => `<div id="${region}" role="listbox" aria-label="Resources - ${region}">${apps.map(app => `<div role="option"><span>${app}</span></div>`).join("")}<input value="input-secret"><textarea>textarea-secret</textarea><select role="listbox"><option>select-secret</option></select><div contenteditable role="listbox">editable-secret</div></div>`).join(""));
    const text = dom.evaluate(browserTextExpression(selector)) as string;
    const records = text.split("\n").filter(line => line.startsWith("[control] ")).map(line => JSON.parse(line.slice(10)));
    const options = records.filter(record => record.role === "option");
    expect(options).toHaveLength(apps.length * (selector ? 1 : regions.length));
    expect(text).toContain("[text]\n" + apps.join("\n"));
    for (const [index, option] of options.entries()) {
      expect(option).toMatchObject({ name: apps[index % apps.length], disabled: false, visible: true });
      expect(option.selector).not.toBeNull();
      const nodes = dom.window.document.querySelectorAll(option.selector);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].textContent).toBe(option.name);
    }
    for (const region of selector ? [selector.slice(1)] : regions) {
      expect(records).toContainEqual(expect.objectContaining({ role: "listbox", name: `Resources - ${region}`, selector: `#${region}` }));
    }
    for (const secret of ["input-secret", "textarea-secret", "select-secret", "editable-secret"]) expect(text).not.toContain(secret);
    expect(text).toContain('"text":false,"controls":false,"facts":false');
  });
  it("uniquely identifies no-id buttons, repeated names/IDs, links and supported interactive roles in the full exact document", () => {
    const dom = browserDom('<section><button id="duplicate" name="same">First</button><a href="/first">First link</a></section><section><button id="duplicate" name="same">Second</button><a href="/second">Second link</a><div role="tab" aria-label="Details" aria-disabled="true"></div><button style="display:none">Hidden</button><fieldset disabled><input aria-label="Unavailable"></fieldset></section>');
    const text = dom.evaluate(browserTextExpression()) as string;
    const records = text.split("\n").filter(line => line.startsWith("[control] ")).map(line => JSON.parse(line.slice(10)));
    expect(records).toHaveLength(7);
    for (const record of records) {
      expect(record.selector).not.toBeNull();
      const nodes = dom.window.document.querySelectorAll(record.selector);
      expect(nodes).toHaveLength(1);
      expect(nodes[0].getAttribute("aria-label") || nodes[0].textContent).toBe(record.name);
    }
    expect(records[4]).toMatchObject({ tag: "div", role: "tab", name: "Details", disabled: true, visible: true });
    expect(records[5]).toMatchObject({ visible: false }); expect(records[6]).toMatchObject({ disabled: true });
    expect(text).toContain('"controls":false');
  });
  it("keeps a separate control budget after long text, reports truncation, and focuses omitted controls with a unique subtree", () => {
    const dom = browserDom(`<p>${"long text ".repeat(1200)}</p>${Array.from({ length: 80 }, (_, index) => `<button>Button ${index}</button>`).join("")}<section id="later"><button>Later action</button></section>`);
    const text = dom.evaluate(browserTextExpression()) as string;
    expect(text.length).toBeLessThan(16000); expect(text).toContain('"text":true'); expect(text).toContain('"controls":true');
    expect(text).toContain('"name":"Button 0"'); expect(text).not.toContain('"name":"Later action"');
    const focused = dom.evaluate(browserTextExpression("#later")) as string;
    expect(focused).toContain('"name":"Later action"'); expect(focused).toContain('"text":false,"controls":false,"facts":false');
    const record = JSON.parse(focused.split("\n").find(line => line.startsWith("[control] "))!.slice(10));
    expect(dom.window.document.querySelectorAll(record.selector)).toHaveLength(1);
    expect(dom.window.document.querySelector(record.selector)?.textContent).toBe("Later action");
    expect(dom.evaluate(browserTextExpression("#absent"))).toEqual({ error: "selector_missing" });
    expect(dom.evaluate(browserTextExpression("button"))).toEqual({ error: "selector_ambiguous" });
    expect(dom.evaluate(browserTextExpression("["))).toEqual({ error: "selector_invalid" });
  });
  it("does not guess selectors beyond structural bounds and reports bounded names/links truthfully", () => {
    const dom = browserDom(`<button id="${"x".repeat(600)}" aria-label="${"label ".repeat(100)}">Ordinary</button><a href="/${"y".repeat(400)}">Link</a>`);
    // Simulate an unrepresentable selector: every structural candidate also matches a duplicate.
    const original = dom.window.document.querySelectorAll.bind(dom.window.document);
    dom.window.document.querySelectorAll = ((selector: string) => selector.includes(":nth-of-type") ? [original("button")[0], original("a")[0]] : original(selector)) as typeof dom.window.document.querySelectorAll;
    const text = dom.evaluate(browserTextExpression()) as string;
    expect(text).toContain('"selector":null'); expect(text).toContain('"facts":true'); expect(text).toContain("selector=null means unavailable");
    expect(text).not.toContain("x".repeat(600)); expect(text).not.toContain("y".repeat(400));
  });
  it.each(["synthetic-private-reflection", 'synthetic +/:"reflection'])("redacts projected control values and selectors, including CSS escaping: %s", secret => {
    const dom = browserDom('<button>Action</button>');
    dom.window.document.querySelector("button")!.setAttribute("id", secret);
    dom.window.document.querySelector("button")!.setAttribute("aria-label", secret);
    const text = dom.evaluate(browserTextExpression()) as string;
    const result = projectBrowserText(text, [secret]);
    expect(result).not.toContain(secret);
    expect(result).toContain('"selector":null');
    expect(result).toContain("[truncation]");
    expect(result).toContain("[control]");
    expect(projectBrowserText("x".repeat(20_000))).toContain("[truncation: filtered observation");
  });
  it("removes hex-escaped protected selectors without changing a safe structural fallback", () => {
    const secret = "123 synthetic\nprivate";
    const unsafe = '[control] ' + JSON.stringify({ selector: '#\\31 23\\ synthetic\\a private' });
    expect(projectBrowserText(unsafe, [secret])).toBe('[control] {"selector":null}');
    const safe = '[control] ' + JSON.stringify({ name: secret, selector: 'button:nth-of-type(1)' });
    expect(projectBrowserText(safe, [secret])).toContain('"selector":"button:nth-of-type(1)"');
    expect(projectBrowserText(safe, [secret])).not.toContain("synthetic");
  });
});
