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
| `src/ui.js` | Caméra, sélection, ordres, interface, minicarte |
| `src/audio.js`, `src/weather.js` | Sons, pluie/neige |
| `src/fow.js` | Brouillard de guerre |
| `src/decor.js` | Décor instancié (poteaux, hérissons, caisses, épaves) |

## Suite possible
Brouillard de guerre, plus d'unités (hélicoptères, génie), éditeur de cartes, multijoueur, puis portage vers Unreal Engine avec de vrais modèles.
