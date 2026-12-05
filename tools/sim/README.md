# Simulation de parties

Des joueurs simulés (bâtisseur assidu, conquérant, explorateur, cliqueur, joueur du soir, idle, débutant) se connectent selon un emploi du temps réel et jouent sur le vrai moteur du jeu.

```bash
cd tools/sim && mkdir -p out
node harness.mjs small 1  > out/small1.json   # petite galaxie ×10, une soirée de 4 h
node harness.mjs medium 1 > out/medium1.json  # galaxie moyenne ×3, 7 jours
node harness.mjs large 1  > out/large1.json   # grande galaxie ×1, 14 jours
node early.mjs 1 120 1 > out/early-x1.json   # début de partie minute par minute, 5 profils, vitesse ×1
python3 analyze.py                            # tableau par style : score, pillages, file vide, jalons…
```

Le deuxième argument est la graine : la même graine rejoue la même partie.
