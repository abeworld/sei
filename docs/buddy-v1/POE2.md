# SEI et Path of Exile 2

## Première session sur Windows

1. Lance `Launch Buddy V1.cmd`, démarre un appel avec ton compagnon, puis ouvre **Buddy**. Coupe le partage d’écran classique s’il est actif.
2. Choisis **PoE 2 · Ice Shot / Snipe Ranger**. Cela crée une fiche distincte. Pour les sessions suivantes, retrouve-la dans **Pinned game profile**. Utilise une fiche par personnage et ligue.
3. Lance le jeu avant de cliquer sur **Start PoE 2** dans Buddy. Laisse **Track my zone automatically** coché pour suivre ta zone. Indique ton niveau et ta configuration actuelle, Ice Shot ou Lightning Arrow. Dans **Spoken reminders**, choisis English, Français ou Off.
4. Parle normalement. Pour montrer un objet, ouvre son infobulle dans PoE 2 au premier plan, appuie une fois sur **Ctrl+Alt+I**, garde l’image stable un instant et pose ta question. La prochaine question vocale ou le bouton **Ask SEI** utilisera cette image une fois. Le bouton **Ask follow-up without screenshot** ne l’utilise pas.
5. Pour reprendre demain, dis « Note dans mon journal, garder le prochain arc pour la transition ». **Save reply to journal** conserve aussi une recommandation choisie. Le journal est modifiable et limité à 3 000 caractères. Les conseils enregistrés restent à vérifier.
6. **End PoE 2 session** arrête le suivi et conserve la fiche. Pour revenir à un autre jeu, sélectionne son profil.

![Fiche de départ de la Ranger dans le panneau Buddy](poe2-profile.png)

## Rappels pendant la partie

SEI peut rappeler un objectif court enregistré dans **Current goal** (160 caractères maximum), suggérer une destination, signaler une récompense encore à vérifier ou donner une anecdote. Les conseils de trajet et de build nécessitent **Occasional** ou **Proactive** dans le réglage des conseils. La case **Occasional checked trivia** contrôle les anecdotes.

Avec **Balanced**, SEI attend au moins six minutes après sa dernière intervention. Avec **Chatty**, il attend au moins quatre minutes. Les rappels s’espacent en l’absence de réponse. **Quiet**, **Focus** et la pause les suspendent. Les rappels sont préparés localement et lus par la voix configurée. Aucun appel au modèle de raisonnement ni capture automatique. SEI garde le silence quand il n’a plus de nouveau conseil pertinent. Il ne voit pas si un combat est en cours.

## Questions utiles pour ce Ranger

- « Je suis encore en Lightning Arrow. Quelle gemme garder pour le prochain boss ? »
- « Je peux déjà tailler Ice Shot. Est-ce que le reste de ma configuration est prêt ? »
- « Compare cet arc à celui importé, en tenant compte de mes résistances et de mon budget. »
- « Pourquoi mon Snipe rate-t-il après le gel ? Qu’est-ce que tu vérifierais en premier ? »
- « Que reste-t-il à vérifier dans cet acte avant de partir ? »

Le [guide de GuyThatDies](https://mobalytics.gg/poe-2/builds/ice-shot-snipe-ranger-leveling) indique **0.5.5**. Il sert de stratégie de campagne. La [fiche Ice Shot](https://poe2db.tw/us/Ice_Shot) signale un changement au palier 5 en 1.0. Vérifie le panneau des gemmes en cas de divergence. Le niveau 31 est un repère de transition du guide. Il ne prouve ni le déblocage ni la présence de toutes les gemmes.

## Données et limites

- **Image** — Un raccourci manuel demande une seule vue de la zone cliente Windows, jusqu’à 3840 × 2160. La capture visible comprend le chat et les fenêtres superposées. Ferme les éléments privés. Les recadrages sont dérivés de cette image. Elle expire après 60 secondes en attente. Aucun flux vidéo, enregistrement de jeu, lecture automatique du presse-papiers ou commande du jeu dans ce mode. [Règles de GGG](https://www.pathofexile.com/developer/docs).
- **Localisation** — Le suivi automatique vérifie le processus Windows de PoE 2 et lit localement les 256 derniers Kio de `logs/Client.txt` pour retrouver la dernière zone de ce lancement du jeu. Il vérifie ensuite les nouvelles lignes toutes les deux secondes, jusqu’à la fin de la session. Si la détection échoue, relance la session Buddy avec le jeu ouvert ou choisis le fichier dans **Optional area tracking**. La sélection manuelle démarre au prochain changement de zone. SEI associe les événements de génération de zone reconnus à une liste de noms des actes 1 à 4. Le chemin du fichier, les messages et les lignes brutes ne sont pas envoyés au modèle par ce suivi. Un changement de zone ne confirme aucune quête. Le nom reconnu peut être enregistré avec **Confirm**. En cas de rotation du fichier, sélectionne-le de nouveau. La couverture 1.0 reste partielle.
- **Personnage** — Les champs, le journal et les exports réduits sont enregistrés dans le fichier Buddy local du profil. Les informations pertinentes accompagnent les questions au modèle configuré. Un niveau saisi manuellement prime sur l’export. Efface le champ pour reprendre le niveau importé. La conversation et l’audio suivent les réglages existants de SEI.
- **Path of Building 2** — Dans **Import and compare**, charge un XML ou colle le code d’export brut, sans lien. Utilise **My current character** pour ton personnage et **Proposed alternative** pour une variante. Vérifie le niveau, la compétence principale, les conditions, les ensembles et les bonus avant de comparer. Les différences portent sur les totaux déjà calculés par PoB. Aucune simulation d’équipement ni connexion au compte GGG. Les passifs proches sont des pistes à vérifier dans l’arbre. Les substitutions de classe et les ensembles d’armes peuvent les modifier.
- **Guide** — Un fichier [Build Planner de GGG](https://www.pathofexile.com/developer/docs/game) au format `.build` est toujours traité comme un objectif. Sélectionne la bonne variante dans le guide. L’import conserve les identifiants des passifs et les associations de gemmes. Vérifie les plages de niveau dans le guide. Aucun fichier du jeu n’est modifié.
- **Recherche** — La recherche approfondie est facultative. Une fois activée avec la recherche web, elle autorise deux recherches, quatre lectures et cinq appels de suivi sur deux minutes, après l’appel initial. Une nouvelle question interrompt la précédente. Les sources visibles distinguent les extraits des pages lues. Les calculs, les limites d’utilisation et la qualité des réponses dépendent du modèle et des données disponibles.

## Références techniques

Références vérifiées le 13 décembre 2026. Les données intégrées sont des extraits de travail pour ce profil local. L’index exclut les images et les textes d’ambiance.

- [GGG, export de prévisualisation 1.0](https://github.com/grindinggear/poe2-skilltree-export/tree/73854d1d3484e99dac5a4f82f3b6e0ab9ee45c18). Identifiants, connexions, noms et effets des passifs remarquables et fondamentaux.
- [Path of Building Community 2, version 0.25.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/9a094f80853e72e5ca4a71530363dd5ea478dcb0). Noms et catégories de gemmes issus de `src/Data/Gems.lua`. Données de jeu © Grinding Gear Games. Les catégories ne suffisent pas à certifier la compatibilité des supports.
- [Identifiants de zones](https://github.com/ovestokke/poe2campain/blob/2bd959f005248ab977d453b43a0ac5eb35496049/data/campaign.normalized.json), antérieurs à la 1.0. Repères de campagne d’après [l’acte 1](https://mobalytics.gg/poe-2/guides/act-1-guide-guythatdies), [l’acte 2](https://mobalytics.gg/poe-2/guides/guythatdies-how-to-complete-act-2) et [la liste des récompenses](https://mobalytics.gg/poe-2/guides/campaign-loot-normal).
- Pour reconstruire l’index depuis les fichiers aux révisions indiquées, exécuter `node scripts/poe2-index.mjs chemin/vers/data.json chemin/vers/Gems.lua`. Le script vérifie les empreintes des deux entrées. Après une mise à jour, revérifier les sources, les empreintes, les changements de règles et les tests avant de changer la version du profil.

Ce projet indépendant n’est ni affilié à Grinding Gear Games ni approuvé par celle-ci.
