import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from "react";

/**
 * Photo avant/après.
 *   - Souris : survol (ou clic) pour dévoiler l'après.
 *   - Écran tactile : curseur à glisser, l'avant à gauche et l'après à droite.
 * Le choix se fait en CSS (`pointer-coarse`), donc sans clignotement au chargement.
 */
export function AvantApres({
  before,
  after,
  title,
  tag,
  aspect,
}: {
  before: string;
  after: string;
  title: string;
  tag: string;
  aspect: string;
}) {
  const [devoile, setDevoile] = useState(false);
  const [position, setPosition] = useState(50);
  const cadre = useRef<HTMLDivElement>(null);
  const depart = useRef<{ x: number; glisse: boolean } | null>(null);

  const placer = (clientX: number) => {
    const r = cadre.current?.getBoundingClientRect();
    if (!r) return;
    setPosition(Math.min(100, Math.max(0, ((clientX - r.left) / r.width) * 100)));
  };

  const debut = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") depart.current = { x: e.clientX, glisse: false };
  };
  const mouvement = (e: PointerEvent<HTMLButtonElement>) => {
    const d = depart.current;
    if (!d) return;
    if (!d.glisse && Math.abs(e.clientX - d.x) < 5) return;
    if (!d.glisse) {
      d.glisse = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    placer(e.clientX);
  };
  const fin = () => {
    depart.current = null;
  };
  const clic = (e: MouseEvent) => {
    if (window.matchMedia("(pointer: coarse)").matches) {
      if (e.detail > 0) placer(e.clientX);
    } else {
      setDevoile((v) => !v);
    }
  };

  return (
    <div
      className="overflow-hidden rounded-2xl outline-1 -outline-offset-1 outline-border focus-within:outline-2 focus-within:outline-tape"
      style={{ "--x": `${position}%` } as CSSProperties}
    >
      <button
        type="button"
        onClick={clic}
        onPointerDown={debut}
        onPointerMove={mouvement}
        onPointerUp={fin}
        onPointerCancel={fin}
        aria-pressed={devoile}
        aria-label={`${title} : voir le résultat après la peinture`}
        data-devoile={devoile}
        /* pan-y : on peut toujours faire défiler la page en partant de la photo */
        className="group block w-full cursor-pointer touch-pan-y select-none text-left [-webkit-touch-callout:none] focus:outline-none"
      >
        <div ref={cadre} className={`relative ${aspect} overflow-hidden`}>
          <img
            src={before}
            alt={`${title} — avant la peinture`}
            loading="lazy"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <img
            src={after}
            alt={`${title} — après la peinture`}
            loading="lazy"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover transition-[clip-path] duration-700 ease-out [clip-path:inset(0_0_0_100%)] group-hover:[clip-path:inset(0)] group-data-[devoile=true]:[clip-path:inset(0)] pointer-coarse:transition-none pointer-coarse:[clip-path:inset(0_0_0_var(--x))]!"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-y-0 left-(--x) hidden w-0.5 -translate-x-1/2 bg-paper shadow-[0_0_8px_rgb(0_0_0/0.5)] pointer-coarse:block"
          >
            <span className="absolute left-1/2 top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper text-navy shadow-lg">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor">
                <path
                  d="M9 6l-6 6 6 6M15 6l6 6-6 6"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </span>
          <span className="absolute left-3 top-3 rounded-full bg-background/80 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground backdrop-blur">
            Avant
          </span>
          <span className="absolute right-3 top-3 rounded-full bg-tape px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-primary-foreground opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-data-[devoile=true]:opacity-100 pointer-coarse:opacity-100">
            Après
          </span>
        </div>
      </button>
      {/* Même curseur pour les lecteurs d'écran et le clavier d'une tablette */}
      <input
        type="range"
        min={0}
        max={100}
        value={Math.round(position)}
        onChange={(e) => setPosition(Number(e.target.value))}
        aria-label={`${title} : curseur avant/après`}
        className="sr-only pointer-fine:hidden"
      />
      <div className="flex items-baseline justify-between gap-3 bg-card px-4 py-3">
        <p className="font-display text-base font-medium text-foreground">{title}</p>
        <p className="text-xs text-muted-foreground">{tag}</p>
      </div>
    </div>
  );
}
