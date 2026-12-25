import { h } from './dom';

export interface ShopItem {
  id: string;
  name: string;
  blurb: string;
  swatch: readonly [string, string, string];
  status: 'owned' | 'open' | 'locked';
  unlockAt: number;
  price: string | null;
}

/** Skins shop panel. Buying goes through the store port; with no store it says purchases aren't on yet. */
export class ShopPanel {
  readonly el: HTMLElement;
  private readonly list = h('div.shop-list');
  private readonly note = h('p.shop-note', { 'data-testid': 'shop-note' });

  constructor(private readonly onBuy: (id: string) => void) {
    const close = h('button.btn.ghost.shop-close', { 'data-testid': 'shop-close' }, 'Close');
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    this.el = h(
      'div.shop',
      { 'data-testid': 'shop', hidden: true },
      h('div.shop-card.chamfer', {}, h('div.shop-head', {}, h('div', {}, h('div.label', {}, 'Skins shop'), h('h2', {}, 'Wear it every day')), close), this.list, this.note),
    );
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === this.el) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.el.hidden;
  }

  open(items: readonly ShopItem[]): void {
    this.note.textContent = 'Owning a skin keeps it open for you every day, whatever the booth scores.';
    this.list.replaceChildren(
      ...items.map((it) => {
        const buy = h('button.btn.shop-buy', { 'data-testid': `buy-${it.id}`, disabled: it.status === 'owned' }, it.status === 'owned' ? 'Owned' : 'Buy');
        buy.addEventListener('click', (e) => {
          e.stopPropagation();
          this.onBuy(it.id);
        });
        const state = it.status === 'owned' ? 'Yours to keep' : it.status === 'open' ? 'Open today for everyone' : `Opens today at ${it.unlockAt}`;
        return h(
          'div.shop-item',
          { 'data-status': it.status },
          h('span.sw', { style: `--a:${it.swatch[0]};--b:${it.swatch[1]};--c:${it.swatch[2]}` }),
          h('div.shop-text', {}, h('b', {}, it.name), h('small', {}, it.blurb), h('small.state', {}, state)),
          h('div.shop-price', {}, h('span', {}, it.price ?? 'Coming soon'), buy),
        );
      }),
    );
    this.el.hidden = false;
  }

  say(text: string): void {
    this.note.textContent = text;
  }

  close(): void {
    this.el.hidden = true;
  }
}
