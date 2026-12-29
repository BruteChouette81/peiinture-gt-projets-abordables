/**
 * Demande de soumission : choix offerts et validation, partagés entre le navigateur et le serveur.
 *
 * Les `value` sont EXACTEMENT celles que le formulaire Facebook écrit dans HubSpot
 * (espaces remplacés par « _ »). Le tri des leads s'en sert pour calculer le score : ne pas
 * les reformuler, même pour corriger une apparente faute.
 */
import { z } from "zod";

export const TYPES_PROJET = [
  { value: "_intérieur", label: "Intérieur" },
  { value: "revêtement_extérieur", label: "Revêtement extérieur" },
  { value: "patio_ou_galerie", label: "Patio ou galerie" },
  { value: "plus_d'un", label: "Plus d'un" },
] as const;

export const NOMBRES_PIECES = [
  { value: "1_pièce", label: "1 pièce" },
  { value: "2_pièces", label: "2 pièces" },
  { value: "3_pièces", label: "3 pièces" },
  { value: "4_pièces_et_plus", label: "4 pièces et plus" },
] as const;

export const ECHEANCES = [
  { value: "dès_que_possible_", label: "Dès que possible" },
  { value: "dans_le_prochain_mois", label: "Dans le prochain mois" },
  { value: "dans_les_3_prochains_mois", label: "Dans les 3 prochains mois" },
  { value: "_je_m'informe_seulement", label: "Je m'informe seulement" },
] as const;

export const TYPE_INTERIEUR = "_intérieur";

type Choix = readonly { value: string; label: string }[];
const parmi = (choix: Choix, message: string) =>
  z.string().refine((v) => choix.some((c) => c.value === v), message);

export const libelle = (choix: Choix, valeur: string) =>
  choix.find((c) => c.value === valeur)?.label ?? valeur;

/** « (418) 555-0123 » → « +14185550123 », le format des leads Facebook. `null` si invalide. */
export function normaliserTelephone(saisie: string): string | null {
  const chiffres = saisie.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(chiffres) ? `+1${chiffres}` : null;
}

/** « g1c3a5 » → « G1C 3A5 ». `null` si ce n'est pas un code postal canadien. */
export function normaliserCodePostal(saisie: string): string | null {
  const brut = saisie.replace(/[\s-]/g, "").toUpperCase();
  return /^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(brut) ? `${brut.slice(0, 3)} ${brut.slice(3)}` : null;
}

export const demandeSchema = z
  .object({
    nom: z.string().trim().min(2, "Inscrivez votre nom.").max(120),
    telephone: z
      .string()
      .max(40)
      .refine((v) => normaliserTelephone(v) !== null, "Inscrivez un numéro à 10 chiffres."),
    courriel: z.union([
      z.literal(""),
      z.string().trim().email("Vérifiez votre courriel.").max(200),
    ]),
    codePostal: z
      .string()
      .max(12)
      .refine((v) => normaliserCodePostal(v) !== null, "Exemple : G1C 3A5."),
    type: parmi(TYPES_PROJET, "Choisissez un type de projet."),
    pieces: z.union([z.literal(""), parmi(NOMBRES_PIECES, "Choisissez le nombre de pièces.")]),
    echeance: parmi(ECHEANCES, "Choisissez une échéance."),
    message: z.string().trim().max(3000, "Message trop long (3 000 caractères maximum)."),
    /** Champ piège, invisible : seuls les robots le remplissent. */
    siteWeb: z.string().max(500),
  })
  .refine((d) => d.type !== TYPE_INTERIEUR || d.pieces !== "", {
    path: ["pieces"],
    message: "Choisissez le nombre de pièces.",
  });

export type Demande = z.infer<typeof demandeSchema>;
