import { useServerFn } from "@tanstack/react-start";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { envoyerDemande } from "@/lib/soumission/api";
import {
  ECHEANCES,
  NOMBRES_PIECES,
  TYPES_PROJET,
  TYPE_INTERIEUR,
  demandeSchema,
  type Demande,
} from "@/lib/soumission/schema";

type Champ = keyof Demande;
type Etat = "saisie" | "envoi" | "echec" | "envoye";

const VIDE: Demande = {
  nom: "",
  telephone: "",
  courriel: "",
  codePostal: "",
  type: "",
  pieces: "",
  echeance: "",
  message: "",
  siteWeb: "",
};

// text-base sur mobile : en dessous de 16 px, l'iPhone zoome dans la page à chaque champ.
const STYLE_CHAMP =
  "scroll-mt-32 w-full rounded-xl border border-paper/35 bg-paper/8 px-4 py-3 text-base text-foreground placeholder:text-paper/60 focus:border-tape focus:outline-none aria-invalid:border-destructive sm:text-sm";

export function FormulaireSoumission({
  telephone,
  lienTelephone,
}: {
  telephone: string;
  lienTelephone: string;
}) {
  const envoyer = useServerFn(envoyerDemande);
  const id = useId();
  const [d, setD] = useState<Demande>(VIDE);
  const [erreurs, setErreurs] = useState<Partial<Record<Champ, string>>>({});
  const [etat, setEtat] = useState<Etat>("saisie");
  const confirmation = useRef<HTMLDivElement>(null);

  // La confirmation est plus courte que le formulaire : sans ça, la page remonte sous le doigt
  // et le client se retrouve au pied de page sans l'avoir vue.
  useEffect(() => {
    if (etat !== "envoye") return;
    confirmation.current?.focus({ preventScroll: true });
    confirmation.current?.scrollIntoView({ block: "center" });
  }, [etat]);

  const soumettre = async (e: FormEvent) => {
    e.preventDefault();
    if (etat === "envoi") return;
    const donnees = { ...d, pieces: d.type === TYPE_INTERIEUR ? d.pieces : "" };
    const resultat = demandeSchema.safeParse(donnees);
    if (!resultat.success) {
      const parChamp: Partial<Record<Champ, string>> = {};
      for (const p of resultat.error.issues) parChamp[p.path[0] as Champ] ??= p.message;
      setErreurs(parChamp);
      const premier = (Object.keys(VIDE) as Champ[]).find((c) => parChamp[c]);
      if (premier) document.getElementById(`${id}-${premier}`)?.focus();
      return;
    }
    setErreurs({});
    setEtat("envoi");
    try {
      const { ok } = await envoyer({ data: resultat.data });
      setEtat(ok ? "envoye" : "echec");
      if (ok) setD(VIDE);
    } catch {
      setEtat("echec");
    }
  };

  const lier = (champ: Champ) => ({
    id: `${id}-${champ}`,
    name: champ,
    value: d[champ],
    onChange: (e: { target: { value: string } }) => {
      const valeur = e.target.value;
      setD((v) => ({ ...v, [champ]: valeur }));
      setErreurs((v) => ({ ...v, [champ]: undefined }));
    },
    "aria-invalid": erreurs[champ] ? true : undefined,
    "aria-describedby": erreurs[champ] ? `${id}-${champ}-erreur` : undefined,
    className: STYLE_CHAMP,
  });

  const bloc = (champ: Champ, label: string, controle: ReactNode) => (
    <div>
      <label htmlFor={`${id}-${champ}`} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {controle}
      {erreurs[champ] && (
        <p id={`${id}-${champ}-erreur`} className="mt-1.5 text-sm font-medium text-tape">
          {erreurs[champ]}
        </p>
      )}
    </div>
  );

  const liste = (champ: Champ, label: string, choix: readonly { value: string; label: string }[]) =>
    bloc(
      champ,
      label,
      <select {...lier(champ)}>
        <option value="" disabled className="bg-background">
          Choisir…
        </option>
        {choix.map((c) => (
          <option key={c.value} value={c.value} className="bg-background">
            {c.label}
          </option>
        ))}
      </select>,
    );

  if (etat === "envoye") {
    return (
      <div
        ref={confirmation}
        role="status"
        tabIndex={-1}
        className="glass outline-none flex flex-col items-center justify-center rounded-2xl p-10 text-center"
      >
        <span
          aria-hidden
          className="grid size-12 place-items-center rounded-full bg-tape text-xl font-bold text-primary-foreground"
        >
          ✓
        </span>
        <h3 className="mt-5 font-display text-2xl font-semibold">C'est reçu, merci !</h3>
        <p className="mt-2 max-w-[36ch] text-sm text-muted-foreground">
          On vous appelle d'ici 24 h pour parler de votre projet. Pressé ? Appelez-nous au{" "}
          <a href={lienTelephone} className="font-semibold whitespace-nowrap text-tape">
            {telephone}
          </a>
          .
        </p>
        <button
          type="button"
          onClick={() => setEtat("saisie")}
          className="mt-6 text-sm font-semibold text-tape hover:text-primary"
        >
          Envoyer une autre demande
        </button>
      </div>
    );
  }

  return (
    <form className="grid content-start gap-4" onSubmit={soumettre} noValidate>
      {bloc("nom", "Prénom et nom", <input type="text" autoComplete="name" {...lier("nom")} />)}
      <div className="grid gap-4 sm:grid-cols-2">
        {bloc(
          "telephone",
          "Téléphone",
          <input type="tel" autoComplete="tel" {...lier("telephone")} />,
        )}
        {bloc(
          "codePostal",
          "Code postal",
          <input
            type="text"
            autoComplete="postal-code"
            placeholder="G1C 3A5"
            {...lier("codePostal")}
          />,
        )}
      </div>
      {bloc(
        "courriel",
        "Courriel (facultatif)",
        <input type="email" autoComplete="email" {...lier("courriel")} />,
      )}
      {liste("type", "Quel type de projet ?", TYPES_PROJET)}
      {d.type === TYPE_INTERIEUR &&
        liste("pieces", "Quelle est l'ampleur du projet ?", NOMBRES_PIECES)}
      {liste("echeance", "Quand souhaitez-vous faire réaliser les travaux ?", ECHEANCES)}
      {bloc(
        "message",
        "Détails du projet (facultatif)",
        <textarea rows={3} {...lier("message")} />,
      )}
      <div className="absolute -left-[9999px]" aria-hidden="true">
        <label htmlFor={`${id}-siteWeb`}>Ne pas remplir</label>
        <input type="text" tabIndex={-1} autoComplete="off" {...lier("siteWeb")} />
      </div>
      {etat === "echec" && (
        <p role="alert" className="rounded-xl border border-tape/60 bg-deep/60 px-4 py-3 text-sm">
          Votre demande n'a pas pu être envoyée. Réessayez, ou appelez-nous au{" "}
          <a href={lienTelephone} className="font-semibold whitespace-nowrap text-tape">
            {telephone}
          </a>
          .
        </p>
      )}
      <button
        type="submit"
        disabled={etat === "envoi"}
        className="justify-self-start rounded-full bg-primary px-7 py-3 text-sm font-bold uppercase tracking-wide text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:opacity-60"
      >
        {etat === "envoi" ? "Envoi en cours…" : "Envoyer ma demande"}
      </button>
      <p className="text-xs text-muted-foreground">
        Vos coordonnées nous servent à vous rappeler au sujet de ce projet.
      </p>
    </form>
  );
}
