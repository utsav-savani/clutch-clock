type Attrs = Record<string, string | number | boolean | undefined>;

/** Tiny element builder: h('div.cls#id', {attr}, ...children). */
export function h<K extends keyof HTMLElementTagNameMap = 'div'>(sel: string, attrs: Attrs = {}, ...kids: (Node | string | null)[]): HTMLElementTagNameMap[K] {
  const [tagPart, ...rest] = sel.split(/(?=[.#])/);
  const el = document.createElement((tagPart || 'div') as K);
  for (const r of rest) {
    if (r.startsWith('.')) el.classList.add(r.slice(1));
    else if (r.startsWith('#')) el.id = r.slice(1);
  }
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of kids) if (k !== null) el.append(k);
  return el;
}

export const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

export function setText(el: Element, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

export const fmtClock = (ms: number): string => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
