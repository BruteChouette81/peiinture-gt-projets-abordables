/**
 * Avant/après et publications affichés sur la page d'accueil.
 *
 * Les données sont dans realisations.json, le plus récent en premier. L'Agent Marketing (Slack)
 * y ajoute ce que la direction approuve, dans le même commit que les images. Changer la forme
 * de ce fichier oblige à changer aussi src/integrations/site.ts dans le dépôt de l'agent.
 *
 * Dépôt PUBLIC : jamais de nom de client, d'adresse ou de numéro de contrat.
 */
import donnees from "./realisations.json";

const FORMATS = {
  "4/3": "aspect-[4/3]",
  "3/4": "aspect-[3/4]",
  "4/5": "aspect-[4/5]",
  "1/1": "aspect-square",
} as const;

const MAX_AVANT_APRES = 9;
const MAX_PUBLICATIONS = 3;

const images = import.meta.glob<string>("../assets/{projets,facebook}/*.jpg", {
  eager: true,
  import: "default",
  query: "?url",
});

function image(chemin: string): string {
  const url = images[`../assets/${chemin}`];
  if (!url) throw new Error(`Image absente : src/assets/${chemin}`);
  return url;
}

const format = (f: string) => FORMATS[f as keyof typeof FORMATS] ?? FORMATS["4/3"];

export const AVANT_APRES = donnees.avantApres.slice(0, MAX_AVANT_APRES).map((p) => ({
  before: image(p.avant),
  after: image(p.apres),
  title: p.titre,
  tag: p.detail,
  aspect: format(p.format),
}));

export const PUBLICATIONS = donnees.publications.slice(0, MAX_PUBLICATIONS).map((p) => ({
  img: image(p.image),
  aspect: format(p.format),
  alt: p.alt,
  text: p.texte,
  href: p.lien,
}));
