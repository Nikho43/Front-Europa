# Front Europa — prototype RTS

Jeu de stratégie en temps réel en 3D dans le navigateur (Three.js, aucun asset externe : tout est généré par le code).
OTAN, Russie et Chine s'affrontent en Europe.

## Jouer
Ouvrir `index.html` via un petit serveur local (les modules ES ne se chargent pas en `file://`) :

```
npx http-server . -p 8080
```
puis http://localhost:8080

## Contenu du prototype
- 3 factions jouables (OTAN, Russie, Chine), chacune avec ses unités nommées et de légers bonus.
- Base : QG, caserne, usine de blindés, derrick (sur les taches de pétrole), tourelle.
- Unités : fusilier, lance-roquettes antichar, char, artillerie automotrice.
- IA adverse (les deux autres factions, qui se battent aussi entre elles), 3 niveaux.
- Cartes procédurales : 3 tailles, lacs, routes, forêts, village européen, fermes.
- Météo : été, pluie d'automne, hiver enneigé, brouillard.
- Destruction : cratères qui déforment le terrain, façades et toits qui tombent en morceaux, ruines, arbres qui tombent et brûlent, épaves de chars.
- Sang et démembrement (désactivable dans le menu).
- Sons synthétisés en WebAudio.
- v2 : cartes jusqu'à 800 unités de côté avec plusieurs villages, immeubles soviétiques, églises orthodoxes, usines désaffectées ;
  ambiance sombre Europe de l'Est (5 météos dont crépuscule) ; brouillard de guerre ; héliport et hélicoptères d'attaque
  (Apache, Ka-52, Z-10) ; traces de chenilles et de pas ; poteaux, hérissons antichars, caisses, fûts, épaves.
- v3 : arsenal complet (40 unités, 22 bâtiments) :
  - infanterie : fusilier, antichar, antiaérien portable, mitrailleur, infirmier, sapeur, tireur d'élite furtif, forces spéciales (C4), espion, opérateur de drones FPV ;
  - véhicules : éclaireur, transport de troupes, VCI, char, char lourd, chasseur de chars, CAESAR, obusier, lance-roquettes multiple, missile balistique, antiaérien canon et missile, guerre électronique, camion du génie, ravitailleur, dépanneuse ;
  - aérien : hélicoptères d'attaque et de transport, drone armé, munition rôdeuse, chasseur, bombardier, appui rapproché (les avions rentrent réarmer à la base aérienne) ;
  - naval : patrouilleur, barge de débarquement, corvette, frégate, destroyer, sous-marin furtif, drone naval kamikaze ;
  - bâtiments : centrale électrique (énergie), dépôt logistique, centre de recherche, centre de renseignement, atelier de réparation, base aérienne, chantier naval, bunker, site antiaérien, batterie côtière, barbelés, murs, champs de mines, silo nucléaire, canon laser, batterie hypersonique.
- Roue technologique (6 branches × 4 niveaux, points de commandement produits par le centre de recherche) : satellites espions, cyberattaques, frappes d'artillerie et de missiles, blindage, protection active, parachutistes, arme nucléaire, laser…
- Blessés : un soldat touché peut tomber ; un camarade ou un infirmier vient le tirer à l'abri et le soigne.
- Carburant : véhicules et hélicoptères consomment du carburant ; ravitaillement par camion, dépôt, héliport, QG.
- Rivière en anneau avec lacs et ponts sur les cartes moyennes et grandes ; grande carte de 1600 unités de côté.
- Menu : 1 à 5 IA, faction et équipe au choix (alliés et ennemis).
- Explosions plus lourdes : colonnes de terre, fumée persistante, cratères éclaboussés, gerbes d'eau, champignon nucléaire.

## Structure
| Fichier | Rôle |
|---|---|
| `src/config.js` | Toutes les données de jeu (factions, unités, bâtiments, météo) |
| `src/main.js` | Menu, création de partie, boucle de jeu |
| `src/terrain.js` | Relief, couleurs, eau, routes, forêts, cratères, grille de navigation |
| `src/pathfinding.js` | A* avec lissage |
| `src/entities.js` | Unités et bâtiments (déplacement, tir, production, destruction) |
| `src/combat.js` | Projectiles, dégâts de zone |
| `src/effects.js` | Particules, débris physiques, sang, traçantes |
| `src/models.js` | Modèles 3D procéduraux |
| `src/ai.js` | IA |
| `src/ui.js` | Caméra, sélection, ordres, interface, minicarte, roue technologique |
| `src/powers.js` | Technologies, pouvoirs de soutien, superarmes |
| `src/fow.js` | Brouillard de guerre |
| `src/decor.js` | Décor instancié |
| `src/audio.js`, `src/weather.js` | Sons, pluie/neige |
| `src/fow.js` | Brouillard de guerre |
| `src/decor.js` | Décor instancié (poteaux, hérissons, caisses, épaves) |

## Suite possible
Brouillard de guerre, plus d'unités (hélicoptères, génie), éditeur de cartes, multijoueur, puis portage vers Unreal Engine avec de vrais modèles.
