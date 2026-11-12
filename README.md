# 🗺️ TrailMap

Application mobile de cartographie et d'exploration de sentiers développée avec **React Native**, **Expo** et **TypeScript**.

---

## ✨ Fonctionnalités principales

- **Exploration de parcours :** Consultation détaillée des sentiers, itinéraires et points d'intérêt.
- **Interface soignée et responsive :** Mise en page optimisée avec gestion fine des espacements et composants réutilisables.
- **Navigation fluide :** Gestion des écrans et transitions natives via Expo Router.
- **Architecture typée :** Codebase structurée et sécurisée avec TypeScript.

---

## 🛠️ Stack Technique

- **Framework :** React Native
- **Écosystème :** Expo (SDK 58)
- **Routage :** Expo Router (File-based routing)
- **Langages :** TypeScript & JavaScript

---

## 📂 Architecture du projet

Le code source est organisé de manière modulaire dans le répertoire `src/` :

```text
trailmap/
├── src/
│   ├── app/          # Écrans et routes de l'application (Expo Router)
│   ├── components/   # Composants UI réutilisables (cartes, boutons, mises en page)
│   └── data/         # Données structurées des sentiers et modèles
├── assets/           # Images, icônes et ressources statiques
├── app.json          # Configuration Expo
├── package.json      # Dépendances et scripts
└── tsconfig.json     # Configuration TypeScript
