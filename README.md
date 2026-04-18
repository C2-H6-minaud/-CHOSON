# 🎵 ÉchoSon — PWA de reconnaissance musicale

## Comment installer sur ton téléphone

### Option 1 : Via un serveur local (recommandé pour iOS/Android)

Tu as besoin d'un serveur HTTPS pour installer une PWA. Le plus simple :

**Via ngrok (gratuit) :**
1. Installe [ngrok](https://ngrok.com/)
2. Lance dans le dossier du projet : `python3 -m http.server 8080`
3. Dans un autre terminal : `ngrok http 8080`
4. Ouvre l'URL https://xxx.ngrok.io sur ton téléphone
5. iOS : bouton Partager → "Sur l'écran d'accueil"  
   Android : menu ⋮ → "Ajouter à l'écran d'accueil"

**Via Netlify Drop (ultra simple) :**
1. Va sur [app.netlify.com/drop](https://app.netlify.com/drop)
2. Glisse-dépose le dossier entier
3. Ton site est en ligne en HTTPS instantanément
4. Ouvre l'URL sur ton téléphone et installe la PWA

### Option 2 : Hébergement GitHub Pages

1. Crée un repo GitHub
2. Upload tous les fichiers
3. Active GitHub Pages dans Settings
4. Ouvre l'URL sur ton téléphone

---

## Fonctionnalités

- **✍️ Paroles** : Écris des fragments de paroles dont tu te souviens
- **🎤 Chanter** : Chante quelques secondes de la chanson
- **🎵 Fredonner** : Fredonne la mélodie sans paroles
- Clic sur un résultat → recherche YouTube automatique
- Fonctionne hors ligne (pour le mode paroles)
- Design adapté au téléphone

## API utilisée

Gemini 1.5 Flash de Google (via ta clé API)

## Structure des fichiers

```
music-finder-pwa/
├── index.html      ← Page principale
├── style.css       ← Styles
├── app.js          ← Logique (Gemini API)
├── sw.js           ← Service Worker (cache offline)
├── manifest.json   ← Config PWA
└── icons/
    ├── icon-192.png
    └── icon-512.png
```
