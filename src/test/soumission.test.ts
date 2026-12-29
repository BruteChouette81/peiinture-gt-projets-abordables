import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  envoyerDansHubSpot,
  proprietesContact,
  proprietesTache,
} from "@/lib/soumission/hubspot.server";
import {
  demandeSchema,
  normaliserCodePostal,
  normaliserTelephone,
  type Demande,
} from "@/lib/soumission/schema";

const demande: Demande = {
  nom: "Jeanne Test Exemple",
  telephone: "(418) 555-0123",
  courriel: "Jeanne@Example.com",
  codePostal: "g1c3a5",
  type: "_intérieur",
  pieces: "2_pièces",
  echeance: "dans_le_prochain_mois",
  message: "Salon <b>et</b> cuisine",
  siteWeb: "",
};

describe("validation", () => {
  it("met le téléphone et le code postal au format des leads Facebook", () => {
    expect(normaliserTelephone("1 418-555-0123")).toBe("+14185550123");
    expect(normaliserTelephone("555-0123")).toBeNull();
    expect(normaliserCodePostal("g1c3a5")).toBe("G1C 3A5");
    expect(normaliserCodePostal("90210")).toBeNull();
  });

  it("exige le nombre de pièces pour l'intérieur seulement", () => {
    expect(demandeSchema.safeParse({ ...demande, pieces: "" }).success).toBe(false);
    expect(
      demandeSchema.safeParse({ ...demande, type: "patio_ou_galerie", pieces: "" }).success,
    ).toBe(true);
  });

  it("refuse une valeur hors liste", () => {
    expect(demandeSchema.safeParse({ ...demande, echeance: "bientôt" }).success).toBe(false);
  });
});

describe("envoi dans HubSpot", () => {
  const appels: { chemin: string; corps: Record<string, unknown> }[] = [];
  let reponses: Record<string, { statut: number; corps: unknown }>;

  beforeEach(() => {
    appels.length = 0;
    vi.stubEnv("HUBSPOT_TOKEN", "jeton-de-test");
    reponses = {
      "/crm/v3/objects/contacts/search": { statut: 200, corps: { results: [] } },
      "/crm/v3/objects/contacts": { statut: 201, corps: { id: "111" } },
      "/crm/v3/objects/tasks": { statut: 201, corps: { id: "222" } },
    };
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const chemin = new URL(url).pathname;
      appels.push({ chemin, corps: JSON.parse(String(init.body)) as Record<string, unknown> });
      const r = reponses[chemin]!;
      return new Response(JSON.stringify(r.corps), { status: r.statut });
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("écrit les mêmes champs qu'un lead Facebook, sans statut (sinon l'agent Leads l'ignore)", () => {
    const p = proprietesContact(demande);
    expect(p).not.toHaveProperty("hs_lead_status");
    expect(p["message"]).toBe(
      "Projet : Intérieur, 2 pièces. Échéance : Dans le prochain mois.\nSalon <b>et</b> cuisine",
    );
    expect(p).toMatchObject({
      firstname: "Jeanne",
      lastname: "Test Exemple",
      phone: "+14185550123",
      email: "jeanne@example.com",
      zip: "G1C 3A5",
      quelle_est_lampleur_du_projet_: "2_pièces",
      source_detaillee: "site_web",
    });
  });

  it("garde le texte du client inoffensif dans la tâche", () => {
    expect(proprietesTache(demande, "1")["hs_task_body"]).toContain("&lt;b&gt;et&lt;/b&gt;");
  });

  it("crée le contact seulement : le tri revient à l'agent Leads", async () => {
    await envoyerDansHubSpot(demande);
    expect(appels.map((a) => a.chemin)).toEqual([
      "/crm/v3/objects/contacts/search",
      "/crm/v3/objects/contacts",
    ]);
  });

  it("ne crée pas de doublon et ne touche pas à une fiche existante", async () => {
    reponses["/crm/v3/objects/contacts/search"]!.corps = {
      results: [{ id: "999", properties: { hubspot_owner_id: "42" } }],
    };
    await envoyerDansHubSpot(demande);
    expect(appels.map((a) => a.chemin)).toEqual([
      "/crm/v3/objects/contacts/search",
      "/crm/v3/objects/tasks",
    ]);
    expect(appels[1]!.corps).toMatchObject({
      properties: { hubspot_owner_id: "42" },
      associations: [{ to: { id: "999" } }],
    });
  });

  it("retrouve la fiche quand HubSpot signale un courriel déjà utilisé", async () => {
    reponses["/crm/v3/objects/contacts"] = {
      statut: 409,
      corps: { message: "Contact already exists. Existing ID: 777" },
    };
    await envoyerDansHubSpot(demande);
    expect(appels.at(-1)!.corps).toMatchObject({ associations: [{ to: { id: "777" } }] });
  });

  it("échoue clairement si HubSpot refuse ou si le jeton manque", async () => {
    reponses["/crm/v3/objects/contacts"] = { statut: 500, corps: {} };
    await expect(envoyerDansHubSpot(demande)).rejects.toThrow("HubSpot 500");
    vi.stubEnv("HUBSPOT_TOKEN", "");
    await expect(envoyerDansHubSpot(demande)).rejects.toThrow("HUBSPOT_TOKEN absent");
  });
});
