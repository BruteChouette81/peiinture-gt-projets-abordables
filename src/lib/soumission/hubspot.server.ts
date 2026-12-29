/**
 * Envoi d'une demande de soumission dans HubSpot, comme un lead Facebook.
 *
 *   - Nouvelle personne : on crée le contact, SANS statut ni tâche. C'est l'agent Leads qui le
 *     trie (statut, score, tâche, message Slack), et il ignore tout contact qui a déjà un statut.
 *   - Personne déjà connue : on ne touche pas à sa fiche. L'agent ne réagit qu'aux créations,
 *     alors on crée nous-mêmes la tâche d'appel.
 *
 * Jeton : variable d'environnement HUBSPOT_TOKEN (Netlify), droits contacts en lecture et écriture.
 */
import {
  ECHEANCES,
  NOMBRES_PIECES,
  TYPES_PROJET,
  TYPE_INTERIEUR,
  libelle,
  normaliserCodePostal,
  normaliserTelephone,
  type Demande,
} from "./schema";

const API = "https://api.hubapi.com";
/** Thomas Berthiaume : reçoit la tâche tant que personne n'est assigné au contact. */
const RESPONSABLE_PAR_DEFAUT = "99455288";
/** Association standard HubSpot « tâche → contact ». */
const ASSOCIATION_TACHE_CONTACT = 204;

class ErreurHubSpot extends Error {
  constructor(
    readonly statut: number,
    readonly corps: string,
    chemin: string,
  ) {
    // Le corps peut contenir des renseignements personnels : il ne va pas dans le message journalisé.
    super(`HubSpot ${statut} sur ${chemin}`);
  }
}

async function appel<T>(chemin: string, corps: unknown): Promise<T> {
  const jeton = process.env["HUBSPOT_TOKEN"];
  if (!jeton) throw new Error("HUBSPOT_TOKEN absent : la demande ne peut pas être envoyée.");
  const reponse = await fetch(`${API}${chemin}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${jeton}`, "Content-Type": "application/json" },
    body: JSON.stringify(corps),
    signal: AbortSignal.timeout(8000),
  });
  if (!reponse.ok) throw new ErreurHubSpot(reponse.status, await reponse.text(), chemin);
  return (await reponse.json()) as T;
}

interface Contact {
  id: string;
  properties?: { hubspot_owner_id?: string | null };
}

const egal = (propertyName: string, value: string) => ({
  filters: [{ propertyName, operator: "EQ", value }],
});

async function trouverContact(telephone: string, courriel: string): Promise<Contact | undefined> {
  const d = telephone.slice(2);
  const { results } = await appel<{ results: Contact[] }>("/crm/v3/objects/contacts/search", {
    filterGroups: [
      egal("phone", telephone),
      egal("phone", `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`),
      ...(courriel ? [egal("email", courriel)] : []),
    ],
    properties: ["hubspot_owner_id"],
    limit: 1,
  });
  return results[0];
}

const descriptionProjet = (d: Demande) =>
  libelle(TYPES_PROJET, d.type) +
  (d.type === TYPE_INTERIEUR ? `, ${libelle(NOMBRES_PIECES, d.pieces).toLowerCase()}` : "");

export function proprietesContact(d: Demande): Record<string, string> {
  const [prenom = "", ...reste] = d.nom.trim().split(/\s+/);
  const proprietes: Record<string, string> = {
    firstname: prenom,
    lastname: reste.join(" "),
    phone: normaliserTelephone(d.telephone) ?? d.telephone,
    email: d.courriel.trim().toLowerCase(),
    zip: normaliserCodePostal(d.codePostal) ?? d.codePostal,
    quel_type_de_projet_: d.type,
    quelle_est_lampleur_du_projet_: d.type === TYPE_INTERIEUR ? d.pieces : d.type,
    quand_souhaitezvous_faire_raliser_les_travaux_: d.echeance,
    // L'agent Leads lit seulement `message` pour évaluer le projet : tout y est donc résumé.
    message: [
      `Projet : ${descriptionProjet(d)}. Échéance : ${libelle(ECHEANCES, d.echeance)}.`,
      d.message,
    ]
      .filter(Boolean)
      .join("\n"),
    source_detaillee: "site_web",
    lifecyclestage: "lead",
  };
  return Object.fromEntries(Object.entries(proprietes).filter(([, v]) => v !== ""));
}

/** Le corps d'une tâche HubSpot est du HTML : ce que le client a écrit doit rester du texte. */
const texte = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r?\n/g, "<br>");

/** Tâche d'appel pour une personne déjà dans HubSpot qui refait une demande. */
export function proprietesTache(
  d: Demande,
  responsable: string,
  maintenant = Date.now(),
): Record<string, string> {
  const p = proprietesContact(d);
  const lignes = [
    "Nouvelle demande reçue par le site web d'une personne déjà dans HubSpot. Sa fiche n'a pas été modifiée.",
    `Nom inscrit : ${d.nom.trim()}`,
    `Téléphone : ${p["phone"]}`,
    ...(p["email"] ? [`Courriel : ${p["email"]}`] : []),
    `Code postal : ${p["zip"]}`,
    `${p["message"]}`,
  ];
  const rappel = String(maintenant + 5 * 60_000);
  return {
    hs_task_subject: `Nouvelle demande du site — rappeler : ${d.nom.trim()}`,
    hs_task_body: lignes.map(texte).join("<br>"),
    hs_timestamp: rappel,
    hs_task_reminders: rappel,
    hs_task_type: "CALL",
    hs_task_priority: "HIGH",
    hs_task_status: "NOT_STARTED",
    hubspot_owner_id: responsable,
  };
}

/** Crée le contact. Renvoie la fiche existante si le courriel est déjà utilisé, sinon `null`. */
async function creerContact(d: Demande): Promise<Contact | null> {
  try {
    await appel("/crm/v3/objects/contacts", { properties: proprietesContact(d) });
    return null;
  } catch (e) {
    const id = e instanceof ErreurHubSpot && e.statut === 409 && e.corps.match(/ID: (\d+)/)?.[1];
    if (id) return { id };
    throw e;
  }
}

export async function envoyerDansHubSpot(d: Demande): Promise<void> {
  const telephone = normaliserTelephone(d.telephone) ?? d.telephone;
  const connu =
    (await trouverContact(telephone, d.courriel.trim().toLowerCase())) ?? (await creerContact(d));
  if (!connu) return;

  await appel("/crm/v3/objects/tasks", {
    properties: proprietesTache(d, connu.properties?.hubspot_owner_id || RESPONSABLE_PAR_DEFAUT),
    associations: [
      {
        to: { id: connu.id },
        types: [
          { associationCategory: "HUBSPOT_DEFINED", associationTypeId: ASSOCIATION_TACHE_CONTACT },
        ],
      },
    ],
  });
}
