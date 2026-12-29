import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { AVANT_APRES, PUBLICATIONS } from "@/content/realisations";
import donnees from "@/content/realisations.json";

const ASSETS = join(process.cwd(), "src/assets");
const entrees = [...donnees.avantApres, ...donnees.publications];

describe("photos du site", () => {
  it("chaque image annoncée existe", () => {
    const images = [
      ...donnees.avantApres.flatMap((p) => [p.avant, p.apres]),
      ...donnees.publications.map((p) => p.image),
    ];
    expect(images.filter((i) => !existsSync(join(ASSETS, i)))).toEqual([]);
  });

  it("chaque clé est unique et chaque texte est rempli", () => {
    expect(new Set(entrees.map((e) => e.cle)).size).toBe(entrees.length);
    expect(entrees.every((e) => Object.values(e).every((v) => v.trim() !== ""))).toBe(true);
  });

  it("aucun numéro de contrat dans ce dépôt public", () => {
    const noms = readdirSync(join(ASSETS, "projets")).join(" ");
    const json = readFileSync("src/content/realisations.json", "utf8");
    expect(`${noms} ${json}`).not.toMatch(/\b(SGT|SM|FAC)-?\d{2,}/i);
  });

  it("les photos ajoutées par l'agent n'ont aucune métadonnée (position GPS, appareil)", () => {
    const recentes = entrees.filter((e) => e.ajoute > "2026-10-08");
    const images = recentes.flatMap((e) => ("image" in e ? [e.image] : [e.avant, e.apres]));
    for (const f of images) {
      expect(readFileSync(join(ASSETS, f)).includes("Exif\0\0"), f).toBe(false);
    }
  });

  it("la page affiche les plus récents, au plus 9 avant/après et 3 publications", () => {
    expect(AVANT_APRES.length).toBe(Math.min(9, donnees.avantApres.length));
    expect(AVANT_APRES[0]!.title).toBe(donnees.avantApres[0]!.titre);
    expect(PUBLICATIONS.length).toBe(Math.min(3, donnees.publications.length));
  });
});
