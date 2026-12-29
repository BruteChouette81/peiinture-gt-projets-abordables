import { createServerFn } from "@tanstack/react-start";

import { envoyerDansHubSpot } from "./hubspot.server";
import { demandeSchema } from "./schema";

/** Reçoit le formulaire du site. `ok: false` = rien n'a été enregistré, le client doit le savoir. */
export const envoyerDemande = createServerFn({ method: "POST" })
  .validator((donnees: unknown) => demandeSchema.parse(donnees))
  .handler(async ({ data }): Promise<{ ok: boolean }> => {
    if (data.siteWeb) return { ok: true }; // robot : on fait semblant
    try {
      await envoyerDansHubSpot(data);
      return { ok: true };
    } catch (e) {
      console.error("Soumission : envoi dans HubSpot échoué.", e);
      return { ok: false };
    }
  });
