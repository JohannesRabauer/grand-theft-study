// Age rating (§ 5c JMStV: visible before the game starts), Impressum and privacy on the title screen. Real links, so this is
// HTML above the canvas (style in play.html), placed in the free band under the title panel. New content may need a new rating.
const SITE = 'https://rabauer.dev/';
const BAND = 0.87; // centre of the free band, as a share of the canvas height

export class LegalNote {
  constructor(canvas) {
    this.canvas = canvas;
    this.el = document.createElement('p');
    this.el.id = 'legal';
    this.el.hidden = true;
    document.body.append(this.el);
    // taps and Enter on the links are not meant for the menu
    for (const type of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) this.el.addEventListener(type, e => e.stopPropagation(), { passive: true });
    this.place = this.place.bind(this);
    window.addEventListener('resize', this.place);
    this.observer = new ResizeObserver(this.place); // the game sizes the canvas after the window's own event
    this.observer.observe(canvas);
  }

  show(t) {
    const link = (path, label) => Object.assign(document.createElement('a'), { href: SITE + path, target: '_blank', rel: 'noopener', textContent: label });
    const age = Object.assign(document.createElement('b'), { textContent: t('menu.legal.age') });
    this.el.replaceChildren(age, ` ${t('menu.legal.reasons')} `, link('impressum/', t('menu.legal.imprint')), ' ', link('datenschutz/', t('menu.legal.privacy')));
    this.el.hidden = false;
    this.place();
  }

  hide() { this.el.hidden = true; }

  place() {
    if (this.el.hidden) return;
    const r = this.canvas.getBoundingClientRect();
    this.el.style.maxWidth = `${Math.min(r.width, window.innerWidth) * 0.94}px`;
    // on a small screen the canvas can be larger than the window: the note always stays fully inside it
    const half = this.el.offsetHeight / 2;
    this.el.style.top = `${Math.min(r.top + r.height * BAND, window.innerHeight - half - 2)}px`;
  }

  destroy() {
    window.removeEventListener('resize', this.place);
    this.observer.disconnect();
    this.el.remove();
  }
}
