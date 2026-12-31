# Quyca

Een open wereld van Colombia in de browser, zonder eigen spelserver. *Quyca* is Muysccubun voor wereld, land en volk.

**Status:** vroege proef op San Andrés. Zie [docs/ARCHITECTUUR.md](docs/ARCHITECTUUR.md).

## Hoe het werkt

- Spelers verbinden rechtstreeks met elkaar via WebRTC ([Trystero](https://github.com/dmotz/trystero), MIT). Openbare relays zorgen alleen voor de kennismaking.
- De wereld is verdeeld in cellen, zodat je alleen verbindt met spelers in de buurt.
- Posities van anderen worden gecontroleerd voordat het spel ze gebruikt.
- Spelers zien elkaars IP-adres. Speel dus met mensen die je vertrouwt.

## Draaien

```sh
npm ci
npm test
npm run build
npm start           # http://127.0.0.1:8080
npm run test:smoke
npm run test:p2p   # alleen P2P vereist internet; beide vereisen Google Chrome
```

## Regels voor deze repo

Alleen eigen code en data die we mogen verspreiden, met bronvermelding. `npm run guard` controleert dat bij elke push.

## Bronnen

| Bestand | Bron | Licentie |
|---|---|---|
| `data/modellen/mensen.bin` | Quaternius via Poly Pizza: [HMnuH5geEG](https://poly.pizza/m/HMnuH5geEG), [XqzeZGB7iU](https://poly.pizza/m/XqzeZGB7iU), [zMyPlQXBzq](https://poly.pizza/m/zMyPlQXBzq), [fjHyMd5Wxw](https://poly.pizza/m/fjHyMd5Wxw); bewerkt met `scripts/data/mensen.mjs` | CC0 1.0 |
| `data/san-andres/osm.json` | © OpenStreetMap contributors | ODbL 1.0 |
| `data/san-andres/grond.png` | © OpenStreetMap contributors | ODbL 1.0 |
| `data/san-andres/gebouwen.json` | Google Open Buildings v3 (CC BY 4.0), verdiepingen van IGAC (CC BY-SA 4.0) | CC BY-SA 4.0 |
| `data/san-andres/hoogte.bin` | Copernicus DEM GLO-30, © DLR e.V. 2010-2014 en © Airbus Defence and Space GmbH 2014-2018, geleverd onder COPERNICUS door de Europese Unie en ESA | Copernicus-voorwaarden |
| `data/san-andres/rif.png` | © Allen Coral Atlas Partnership en Arizona State University | CC BY 4.0 |
| `data/san-andres/diepte.bin` | © OpenStreetMap contributors, © Allen Coral Atlas Partnership, ETOPO1 (NOAA) en GMTED2010/SRTM (USGS) via AWS Terrain Tiles; bewerkt tot speldiepte, geen navigatiekaart | ODbL 1.0, CC BY 4.0, publiek domein |
| `data/san-andres/diepte.json` | © OpenStreetMap contributors, © Allen Coral Atlas Partnership, ETOPO1 (NOAA) en GMTED2010/SRTM (USGS) via AWS Terrain Tiles; bewerkt tot speldiepte, geen navigatiekaart | ODbL 1.0, CC BY 4.0, publiek domein |

De data is bijgesneden, vereenvoudigd en omgerekend met `scripts/data/san-andres.py` en `scripts/data/diepte.py`. De code valt onder de MIT-licentie.
Zie [CI en kaartbouw](docs/CI.md) voor budgetten, duurproeven en de proef op Providencia.
