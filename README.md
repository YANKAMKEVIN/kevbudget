# Kevbudget — le budget du foyer

Application web installable (PWA) pour tenir le budget de la maison : dépenses, budgets par catégorie,
abonnements et charges fixes, objectifs d'épargne, import des relevés bancaires CSV.
**Tout reste sur l'appareil** : pas de compte, pas de serveur, pas de pistage. Fonctionne hors-ligne.

## Ce qu'elle fait

- **Accueil** : reste du mois estimé (rythme des dépenses + prélèvements à venir), répartition des
  dépenses, six derniers mois, conseils actionnables (budget dépassé, hausse inhabituelle, opérations à classer).
- **Import de relevés CSV** : Boursorama, Crédit Agricole, BNP Paribas, Société Générale, Revolut, N26,
  Fortuneo, et tout fichier avec date / libellé / montant (ou débit / crédit), même sans en-tête.
  Encodage Windows-1252, montants « 1 234,56 », dates JJ/MM/AA, dédoublonnage au réimport.
- **Classement automatique** : ~200 enseignes françaises reconnues ; chaque correction est apprise
  et appliquée aux autres opérations du même marchand.
- **Budgets** mensuels avec repère de rythme (« à 40 % du mois, j'ai dépensé 70 % »), suggestions
  d'après l'historique, mois budgétaire réglable (paie le 25…).
- **Abonnements & charges** : coût mensuel/annuel, échéancier sur 30 jours, détection des
  prélèvements récurrents dans les relevés.
- **Épargne** : objectifs avec échéance et effort mensuel nécessaire.
- **Sauvegarde** : IndexedDB, format versionné avec migrations, réparation élément par élément,
  une copie de secours par jour (5 gardées), export/restauration JSON, export CSV. Annulation de chaque action.
- Mode clair / sombre, mobile d'abord, navigation au clavier, `prefers-reduced-motion` respecté.

## Développer

```bash
npm install
npm run dev        # http://localhost:5173  (?today=2026-11-27 pour figer la date)
npm run ci         # types + lint + tests + build + parcours navigateur complet
```

`npm run e2e` joue le parcours complet dans Chromium (premier lancement, saisie, import de deux
relevés, réimport, apprentissage, budget, abonnement, objectif, annulation, rechargement, démo,
mode sombre, hors-ligne, téléphone) et dépose les captures dans `e2e/out/`.

## Architecture

```
src/domain   logique pure, testée : montants, dates, règles, budgets, abonnements, objectifs, conseils
src/csv      lecture CSV (RFC 4180), détection banque/colonnes, aperçu d'import dédoublonné
src/store    réducteur pur, magasin avec annulation, sauvegarde versionnée, persistance IndexedDB
src/demo     foyer de démonstration déterministe
src/ui       interface Preact : écrans, feuilles modales, graphiques SVG faits main
public/sw.js service worker (hors-ligne)
```

Montants en centimes entiers, dates en chaînes `AAAA-MM-JJ` : aucun arrondi flottant, aucun
piège de fuseau horaire.
