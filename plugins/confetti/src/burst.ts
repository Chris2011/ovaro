/** Its own colours (a plugin's, not the app's theme): bright pieces that read on light and dark. */
const COLORS = ['#00c8ff', '#2563ff', '#8b3dff', '#37c5ab', '#fd9a00', '#ea4e9d'];

/** A burst of confetti from the lower middle of the screen; nothing for people who asked for less motion. */
export function burst(): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9999;overflow:hidden';
  for (let i = 0; i < 80; i++) {
    const piece = document.createElement('span');
    const x = 50 + (Math.random() - 0.5) * 30;
    piece.style.cssText = `position:absolute;left:${x}%;top:60%;width:8px;height:12px;border-radius:2px;background:${COLORS[i % COLORS.length]}`;
    piece.animate(
      [
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        {
          transform: `translate(${(Math.random() - 0.5) * 900}px, ${-300 - Math.random() * 400}px) rotate(${Math.random() * 720}deg)`,
          opacity: 1,
          offset: 0.5,
        },
        { transform: `translate(${(Math.random() - 0.5) * 1200}px, 600px) rotate(${Math.random() * 1440}deg)`, opacity: 0 },
      ],
      { duration: 1600 + Math.random() * 800, easing: 'cubic-bezier(.2,.7,.4,1)' },
    );
    layer.append(piece);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2600);
}
