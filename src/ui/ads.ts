import type { AdSlot, SponsorCreative } from '../app/monetize';
import { placeholder } from '../app/monetize';
import { h, setText } from './dom';

/** A sponsor slot. Shows a creative from config, or a clearly marked "your brand here" placeholder. */
export class SponsorView {
  readonly el: HTMLElement;
  private readonly tag = h('span.ad-tag');
  private readonly head = h('b.ad-head');
  private readonly sub = h('small.ad-sub');
  private readonly img = h<'img'>('img.ad-img', { alt: '' });
  private current = '';

  constructor(readonly slot: AdSlot) {
    this.el = h(`aside.ad.ad-${slot}`, { 'data-testid': `ad-${slot}`, 'aria-label': 'Sponsor' }, this.img, h('div.ad-text', {}, this.tag, this.head, this.sub));
    this.set(placeholder(slot));
  }

  set(c: SponsorCreative): void {
    const key = `${c.headline}|${c.sub ?? ''}|${c.image ?? ''}`;
    if (key === this.current) return;
    this.current = key;
    this.el.dataset.placeholder = c.placeholder ? '1' : '0';
    setText(this.tag, c.placeholder ? 'Sponsor slot' : 'Sponsored');
    setText(this.head, c.headline);
    setText(this.sub, c.sub ?? '');
    if (c.image) {
      this.img.src = c.image;
      this.img.hidden = false;
    } else {
      this.img.removeAttribute('src');
      this.img.hidden = true;
    }
    this.el.classList.remove('swap');
    void this.el.offsetWidth;
    this.el.classList.add('swap');
  }
}
