# Badge Card (FR)

Carte Home Assistant « **badges du portail** » : photo du portail en tête, une ligne par personne avec ses initiales, la musique jouée à son passage et l'heure du dernier passage (relative « il y a 3 h 20 » et absolue « Aujourd'hui à 18:03 »). Les passages récents sont mis en avant en vert, les anciens sont estompés mais toujours visibles. Style verre, thème clair/sombre automatique, éditeur visuel, textes en français.

**Nouveau en v2**
- **Photo** du portail en tête de carte (titre et résumé posés dessus).
- **Droit d'accès** : un appui sur une personne ouvre son panneau avec l'interrupteur « Accès autorisé / Badge bloqué ». Les badges bloqués sont signalés en rouge.
- **Musique** de chaque personne : liste déroulante pour la changer, bouton ▶ pour l'écouter sur l'enceinte du portail.
- **Bandeau en direct** : « Johan vient de badger », « accès refusé » ou « Badge inconnu » pendant le passage.
- **Onglet Sonnette** (v2.3) : affiché si l'interrupteur de musique aléatoire existe. Dernier appui sur la sonnette, marche/arrêt de la musique aléatoire, dernière musique jouée (▶ pour la réécouter) et musiques du tirage (un appui sur une musique la retire ou la remet). Bandeau « On sonne au portail ! » pendant un appui.
- **Musique selon la saison** (v2.2) : choisir « Selon la saison » dans la musique d'une personne affiche ses 4 musiques (printemps, été, automne, hiver), la saison en cours mise en avant, chacune avec son bouton ▶.
- **Remplacer le badge** (v2.1) : bouton dans le panneau de la personne ; le prochain badge passé sur le lecteur devient le sien (1 minute maximum, bouton Annuler). Le résultat s'affiche dans le panneau (« Nouveau badge enregistré » ou « Ce badge est déjà celui de … »).

## Installation (HACS)
HACS → ⋮ → Dépôts personnalisés → `https://github.com/Johan854/badge-card`, catégorie **Tableau de bord**. Puis recharger le navigateur (Ctrl+F5).

## Exemple
```yaml
type: custom:badge-card
title: Portail
image: /local/image/portail.jpg
live_entity: sensor.nom_du_badge
people:
  - input_text.badge_johan
  - input_text.badge_julie
  - entity: input_text.badge_marie_luce
    name: Marie-Luce
```

## Entités de chaque personne
La carte part de l'entité « dernier pointage » et trouve seule les deux autres, nommées de la même façon :

| Entité | Rôle |
|---|---|
| `input_text.badge_<prenom>` | Dernier pointage (obligatoire) |
| `input_boolean.badge_<prenom>_autorise` | Droit d'accès, ON = autorisé (facultatif) |
| `input_select.badge_<prenom>_musique` | Musique jouée au passage, `Aucune` = pas de musique (facultatif) |
| `input_select.badge_<prenom>_musique_printemps` / `_ete` / `_automne` / `_hiver` | Musiques de saison, utilisées si la musique vaut `Selon la saison` (facultatif) |
| `input_text.badge_<prenom>_numero` | Numéro de son badge : affiche « Remplacer le badge » (facultatif) |

Le remplacement de badge utilise aussi deux entités communes : `learn_entity` (la carte y écrit le prénom en slug de la personne qui attend son badge, vide = rien en cours) et `learn_message` (résultat `slug|ok|texte` ou `slug|ko|texte`, écrit par l'automatisation d'enregistrement). Le package Home Assistant qui va avec (lecteur Wiegand sur ESPHome) gère la lecture et l'enregistrement.

Sans ces entités, la ligne fonctionne comme en v1 (un appui ouvre les détails). Pour d'autres noms, les indiquer par personne :
```yaml
people:
  - entity: input_text.badge_johan
    autorise: input_boolean.acces_johan
    musique: input_select.son_johan
```

Le bouton ▶ allume l'interrupteur `music_prefix` + nom de la musique en slug (`Marche impériale` → `switch.espbadgesportail_marche_imperiale`).

## Formats d'heure lus
`28/10/2026 18:42`, `2026-10-28 18:42:05` (ISO), `18:42` (aujourd'hui, ou hier si l'heure est dans le futur), timestamp Unix. Une valeur non reconnue est affichée telle quelle. Si la valeur ne contient pas de date, utilise `time_source: changed` (heure du dernier changement de l'entité).

## Options
| Option | Défaut | Description |
|---|---|---|
| `people` | `[]` | Liste d'entités (`input_text`, `input_datetime`, `sensor`…) ou d'objets `{entity, name, icon, autorise, musique}` |
| `title` | `Accès` | Titre |
| `image` | – | Photo en tête, ex. `/local/image/portail.jpg` |
| `image_height` | `170` | Hauteur de la photo (px) |
| `image_position` | `center` | Cadrage : `center`, `top`, `bottom` |
| `controls` | `true` | Droit d'accès et musique réglables depuis la carte |
| `live_entity` | – | Capteur du nom du badge lu (ex. `sensor.nom_du_badge`) pour le bandeau en direct |
| `music_prefix` | `switch.espbadgesportail_` | Début des interrupteurs de musique de l'ESP |
| `season_entity` | `sensor.saison_meteo` | Saison en cours (`spring`/`summer`/`autumn`/`winter` ou en français) |
| `doorbell_entity` | `binary_sensor.portail_visiteur` | Bouton de sonnette |
| `doorbell_random` | `input_boolean.sonnette_musique_aleatoire` | Musique aléatoire marche/arrêt (l'onglet Sonnette n'apparaît que si elle existe) |
| `doorbell_last` | `input_text.sonnette_derniere_musique` | Dernière musique jouée (entity_id de l'interrupteur) |
| `doorbell_excluded` | `input_text.sonnette_musiques_exclues` | Musiques retirées du tirage, fins de noms séparées par des virgules (`noel,dracula`) |
| `learn_entity` | `input_text.badge_apprentissage` | Personne qui attend son nouveau badge |
| `learn_message` | `input_text.badge_apprentissage_message` | Résultat du dernier enregistrement |
| `recent_minutes` | `60` | Un passage plus récent est mis en avant |
| `old_days` | `7` | Au-delà, la ligne est estompée |
| `sort_by_recent` | `false` | Trier du plus récent au plus ancien |
| `time_source` | `auto` | `auto` (valeur de l'entité), `value`, `changed` (dernier changement) |
| `empty_text` | `Pas encore de passage` | Texte si aucun passage |
| `theme` | `auto` | `auto`, `light`, `dark` |

Le bloc « Nuance de couleur » est identique à celui des autres cartes.
