const LIMIT = 16_000;
export function projectBrowserText(text: string, protectedValues: readonly string[] = []): string {
  // Replace before bounding, including URL/JSON escaped reflections. No word-based redaction.
  const redact = (text: string) => {
    for (const value of protectedValues) if (value) {
      for (const variant of new Set([value, encodeURIComponent(value), encodeURI(value), JSON.stringify(value).slice(1, -1)])) text = text.split(variant).join("[REDACTED]");
    }
    return text.replace(/https?:\/\/[^\s<>"']+/g, raw => {
      try { const url = new URL(raw); if (url.username || url.password) return "[REDACTED URL]"; return raw; }
      catch { return "[REDACTED URL]"; }
    });
  };
  text = text.split("\n").map(line => {
    if (!line.startsWith("[control] ")) return line;
    try {
      const record = JSON.parse(line.slice(10));
      if (typeof record.selector !== "string") return line;
      // A redacted selector is no longer the uniquely verified selector. Mark it
      // unavailable, including CSS-escaped reflections, without sending secrets to the page.
      const decoded = record.selector.replace(/\\([0-9a-f]{1,6}\s?|[^\r\n])/gi, (_: string, escape: string) => /^[0-9a-f]{1,6}\s?$/i.test(escape) ? String.fromCodePoint(Math.min(parseInt(escape.trim(), 16) || 0xfffd, 0x10ffff)) : escape);
      if (redact(record.selector) !== record.selector || redact(decoded) !== decoded) { record.selector = null; return "[control] " + JSON.stringify(record); }
    } catch { /* ordinary untrusted text is still filtered below */ }
    return line;
  }).join("\n");
  text = redact(text);
  const notice = "\n[truncation: filtered observation exceeded 16000 chars]";
  return text.length > LIMIT ? text.slice(0, LIMIT - notice.length) + notice : text;
}

/** Shared rendered/disabled facts for observations and each action resolution. */
export const BROWSER_CONTROL_STATE = `(element => {
  const style = getComputedStyle(element);
  const visible = element.getClientRects().length > 0 && style.display !== 'none' && style.visibility !== 'hidden' && style.visibility !== 'collapse' && style.opacity !== '0'
    && (typeof element.checkVisibility !== 'function' || element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }));
  let disabled = element.matches(':disabled');
  for (let node = element; node && !disabled; node = node.assignedSlot || node.parentElement || node.getRootNode().host) disabled = node.matches('[aria-disabled="true"],[inert]');
  return { disabled, visible };
})`;

/** Check rendered text in the document, not visibility of the body enclosing it. */
export function browserVisibleTextExpression(text: string): string {
  return `(() => {
    const body = document.body, needle = ${JSON.stringify(text)};
    // Keep the common pending poll cheap, and preserve the browser's rendered substring semantics.
    if (!body || !body.innerText?.includes(needle)) return 'pending';
    const styles = new WeakMap();
    const styleFor = element => {
      let style = styles.get(element);
      if (!style) { style = getComputedStyle(element); styles.set(element, style); }
      return style;
    };
    const notPainted = style => style.display === 'none' || style.opacity === '0' || style.contentVisibility === 'hidden';
    if (notPainted(styleFor(document.documentElement)) || notPainted(styleFor(body))) return 'pending';
    const range = document.createRange(), stack = [body];
    let tail = '', excluded = false;
    const omit = text => { if (text.trim()) { excluded = true; tail = ''; } };
    const append = (text, collapseSpace = false) => {
      if (collapseSpace && /[ \\n\\t]$/.test(tail)) text = text.replace(/^ +/, '');
      const run = tail + text;
      tail = run.slice(Math.max(0, run.length - needle.length));
      return run.includes(needle);
    };
    while (stack.length) {
      const node = stack.pop();
      if (typeof node === 'string') { if (append(node)) return 'ready'; continue; }
      if (node.nodeType === Node.TEXT_NODE) {
        const style = styleFor(node.parentElement);
        if (style.visibility === 'hidden' || style.visibility === 'collapse') { omit(node.data); continue; }
        range.selectNodeContents(node);
        if (!range.getClientRects().length) { omit(node.data); continue; }
        const collapseSpace = !['pre', 'pre-wrap', 'break-spaces'].includes(style.whiteSpace);
        let part = collapseSpace ? node.data.replace(style.whiteSpace === 'pre-line' ? /[ \\t\\r\\f]+/g : /[ \\t\\r\\n\\f]+/g, ' ') : node.data;
        if (style.textTransform === 'uppercase') part = part.toUpperCase();
        if (style.textTransform === 'lowercase') part = part.toLowerCase();
        if (append(part, collapseSpace)) return 'ready';
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(node.tagName)) continue;
      const style = styleFor(node);
      if (style.display === 'none') continue;
      if (notPainted(style)) { omit(node.textContent); continue; }
      const boundary = node.tagName === 'BR' ? '\\n' : style.display === 'table-cell' ? '\\t'
        : style.display === 'contents' || style.display.startsWith('inline') ? '' : '\\n';
      if (boundary && append(boundary)) return 'ready';
      if (boundary && node.tagName !== 'BR') stack.push(boundary);
      for (let child = node.lastChild; child; child = child.previousSibling) stack.push(child);
    }
    // When no rendered part was excluded, keep native innerText for details
    // such as locale-specific casing and browser-generated line breaks.
    return excluded ? 'pending' : 'ready';
  })()`;
}

/** Fixed internal projection. Text and controls have independent budgets below the outer 16K limit. */
export function browserTextExpression(selector?: string, referenceScope?: string): string {
  return `(() => {
  const lines = [], controls = []; let textSize = 0, controlSize = 0, textTruncated = false, controlsTruncated = false, factsTruncated = false;
  const scope = ${JSON.stringify(referenceScope ?? null)};
  const refs = [];
  if (scope) globalThis.__piBrowserSnapshot = { scope, refs };
  let root = document.body;
  ${selector === undefined ? "" : `let roots; try { roots = document.querySelectorAll(${JSON.stringify(selector)}); } catch { return { error: 'selector_invalid' }; }
  if (roots.length !== 1) return { error: roots.length ? 'selector_ambiguous' : 'selector_missing' }; root = roots[0];`}
  const bounded = (value, limit) => { value = String(value || ''); if (value.length > limit) factsTruncated = true; return value.slice(0, limit); };
  // Composite listboxes contain observable options; native/select and editable values remain opaque.
  const field = node => ['INPUT','TEXTAREA','SELECT'].includes(node.tagName) || node.hasAttribute('contenteditable') || ['textbox','searchbox','combobox','spinbutton','slider'].includes(node.getAttribute('role'));
  const children = node => {
    if (!scope) return node.childNodes;
    if (node.shadowRoot) return node.shadowRoot.childNodes;
    if (node.tagName === 'SLOT') { const assigned = node.assignedNodes({ flatten: true }); if (assigned.length) return assigned; }
    return node.childNodes;
  };
  const nameText = node => {
    const parts = [], stack = [node]; let size = 0;
    while (stack.length && size < 161) {
      const item = stack.pop();
      if (item.nodeType === 3) { const text = item.textContent.trim(); parts.push(text.slice(0, 161 - size)); size += text.length; }
      else if (item.nodeType === 1 && !field(item) && !['SCRIPT','STYLE','NOSCRIPT'].includes(item.tagName)) {
        const nodes = children(item);
        for (let i = nodes.length - 1; i >= 0; i--) stack.push(nodes[i]);
      }
    }
    if (stack.length || size > 160) factsTruncated = true;
    return parts.join(' ').slice(0, 161);
  };
  // Structural candidates repeat across controls. Cache the unique match (or lack
  // of one) only within this synchronous projection, not across snapshots.
  const selectorMatches = new Map();
  const unique = (candidate, node) => {
    if (candidate.length > 512) return false;
    if (!selectorMatches.has(candidate)) {
      let match = null;
      try { const matches = document.querySelectorAll(candidate); if (matches.length === 1) match = matches[0]; } catch { /* invalid candidate */ }
      selectorMatches.set(candidate, match);
    }
    return selectorMatches.get(candidate) === node;
  };
  const selectorFor = node => {
    if (node.getRootNode() !== document) return null;
    if (node.id) { const candidate = '#' + CSS.escape(node.id); if (unique(candidate, node)) return candidate; }
    const tag = node.tagName.toLowerCase(), name = node.getAttribute('name');
    if (name) { const candidate = tag + '[name="' + CSS.escape(name) + '"]'; if (unique(candidate, node)) return candidate; }
    let current = node, parts = [];
    for (let depth = 0; current && depth < 16; depth++, current = current.parentElement) {
      let index = 1; for (let sibling = current.previousElementSibling; sibling; sibling = sibling.previousElementSibling) if (sibling.tagName === current.tagName) index++;
      parts.unshift(current.tagName.toLowerCase() + ':nth-of-type(' + index + ')');
      const candidate = parts.join(' > '); if (candidate.length > 512) break;
      if (unique(candidate, node)) return candidate;
    }
    return null;
  };
  const roles = ['button','link','checkbox','radio','switch','tab','menuitem','menuitemcheckbox','menuitemradio','combobox','listbox','option','slider','spinbutton','textbox','searchbox','treeitem'];
  const stack = root ? [root] : [];
  while (stack.length) {
    const node = stack.pop();
    if (node.nodeType === 3) {
      const text = node.textContent.trim(); if (!text) continue;
      const available = Math.max(0, 6000 - textSize - 1), part = text.slice(0, Math.min(500, available));
      if (part) { lines.push(part); textSize += part.length + 1; }
      if (part.length < text.length) textTruncated = true;
      continue;
    }
    if (node.nodeType !== 1 || ['SCRIPT','STYLE','NOSCRIPT'].includes(node.tagName)) continue;
    const role = node.getAttribute('role') || '', isField = field(node);
    const interactive = isField || ['BUTTON','A','SUMMARY'].includes(node.tagName) || roles.includes(role);
    if (interactive) {
      if (controls.length >= 64 || controlSize >= 8000) controlsTruncated = true;
      else {
        const label = node.getAttribute('aria-label') || Array.from(node.labels || []).map(nameText).join(' ') || node.getAttribute('placeholder') || (isField ? '' : nameText(node)) || node.getAttribute('name') || node.type || node.tagName.toLowerCase();
        const record = { tag: bounded(node.tagName.toLowerCase(), 32), role: bounded(role, 32), name: bounded(label, 160), ...${BROWSER_CONTROL_STATE}(node), selector: selectorFor(node), ...(scope ? { ref: scope + ':' + refs.length } : {}), ...(node.tagName === 'A' && node.href ? { href: bounded(node.href, 300) } : {}) };
        const line = '[control] ' + JSON.stringify(record);
        if (controlSize + line.length + 1 <= 8000) { controls.push(line); if (scope) refs.push(new WeakRef(node)); controlSize += line.length + 1; } else controlsTruncated = true;
      }
    }
    if (!isField) {
      const nodes = children(node);
      for (let i = nodes.length - 1; i >= 0; i--) stack.push(nodes[i]);
    }
  }
  return '[snapshot budgets: text=6000 chars; controls=8000 chars/64 records; selector=null means unavailable]\\n'
    + '[truncation] ' + JSON.stringify({ text: textTruncated, controls: controlsTruncated, facts: factsTruncated })
    + '\\nUse a unique subtree selector in this exact frame to focus omitted content.\\n[text]\\n' + lines.join('\\n') + '\\n[controls]\\n' + controls.join('\\n');
})()`;
}
