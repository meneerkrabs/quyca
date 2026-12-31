# Controles en kaartbouw

## Spel

Na `npm ci` draait `npm run guard` op alle Git-bestanden (dus eerst toevoegen aan de index). Maximaal 5 MB per bestand, geen lokale machinepaden, bekende sleutelpatronen of uitgesloten bronnen. Dit is een vangnet, geen bewijs van herkomst. Geef ieder bestand onder `data/` een eigen tabelrij in README met exact pad, bron en licentie. JSON heeft ook niet-lege velden `bron` en `licentie` nodig.

`npm test` bouwt eerst `dist`. De tests openen beide HTML-pagina's onder `/quyca/`, controleren hun verwijzingen en laden de wereld. `npm run test:smoke` opent beide profielen in lokale Chrome. Een server die nergens anders bestanden aanbiedt, maakt verwijzingen naar de domeinroot zichtbaar. Screenshots staan in `dist/schermen` tot de volgende build.

CI draait op PR's en pushes naar main en ci. Elk `test/*.browser.mjs` is een zelfstandig Node-programma met een eigen runner, naast de desktop- en mobieltest. Gebruik `open()` uit `test/browser.mjs`, sluit altijd in `finally` en schrijf eventuele beelden naar `dist/schermen`. De samenvatting vermeldt de bestanden; download `schermen-<test>` binnen vijf dagen. Maximaal tien browserjobs tegelijk.

De meting rapporteert de omvang van de spelbundel voor en na gzip, tijd tot het derde frame (eenmaal per profiel), gemiddelde CPU-tijd van 240 stappen zonder render en renderstatistieken op drie vaste wegpunten. Er is geen fps-eis op SwiftShader. Laag: maximaal 120 calls en 250 MB (Chrome JS-geheugen als benadering, geen GPU- of procesmeting). Het bestaande eiland overschrijdt het doel van 600.000 driehoeken met 710.385. CI waarschuwt boven het doel en blokkeert verdere groei. `STRICT_BUDGET=1 npm run test:smoke` handhaaft het doel zonder uitzondering. Verwijder de tijdelijke uitzondering zodra terrain en buildings detail op afstand verminderen. Hoog heeft geen voorgeschreven grens.

`npm run test:duur -- 17` speelt 30 gesimuleerde minuten versneld af na de build. Elke seconde nieuwe stuurinvoer, 60 stappen per seconde, een render per minuut. Minder dan één meter afgelegde weg in 15 seconden, niet-eindige waarden, fouten, 250 MB of 32 MB groei sinds de eerste GC-meting stoppen de test. Dit meet de JS-heap plus externe buffers, geen volledige grafische belasting. `duur.yml` draait dagelijks om 07:23 UTC en handmatig met drie seeds.

`duo.yml` is handmatig: bij ontbrekende test slaat de matrix over. Anders krijgen twee aparte machines respectievelijk `node test/net-duo.mjs a` en `node test/net-duo.mjs b`, met dezelfde eenmalige willekeurige `NET_CODE` in de omgeving. Behandel de code in openbare logs niet als geheim. Herstart beide rollen tegelijk. Openbare relays en NAT zijn bewust geen PR-vereiste.

`pages.yml` blijft uit totdat de beheerder GitHub Actions als Pages-bron kiest en de repositoryvariabele `PAGES_ENABLED` op `true` zet. Alleen pushes op main; na controle wordt opnieuw gebouwd zonder screenshots. Alleen de deployjob krijgt Pages- en OIDC-schrijfrechten. Handmatige workflows moeten op de standaardbranch staan voordat GitHub de startknop aanbiedt.

## Proef: Providencia

Gebruik Python 3.13 en de vier pakketten uit `kaart.yml`. Vanaf de projectroot:

```sh
python scripts/data/proef.py download
for i in 0 1 2 3; do
  python scripts/data/san-andres.py dist/proef/bron dist/proef/tegel-$i --area providencia --tile $i
done
python scripts/data/proef.py check
```

`kaart.yml` doet handmatig één GET van het [open Copernicus GLO-30-bronbestand](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N13_00_W082_00_DEM/Copernicus_DSM_COG_10_N13_00_W082_00_DEM.tif), verifieert de vaste checksum en deelt het via artifact `dem` (één dag). De vier parallelle taken lezen elk een rastervenster. Artifacts `tegel-0` tot `tegel-3` (NW, NO, ZW, ZO; drie dagen) bevatten hoogte.bin en metadata inclusief bron en gebruiksvoorwaarden. De slottaak vergelijkt gedeelde randen en toetst de piekhoogte. Alleen hoogte, niet bedoeld als speelbare wereld.

Zonder `--tile` maakt de converter alle lagen uit lokale bronnen. `python scripts/data/san-andres.py BRONMAP UITMAP` blijft San Andrés. Voor `--area providencia` zijn naast de gedeelde osm.json en google.csv.gz ook 13.tif, prbenthic.geojson en de IGAC-bestanden voor gemeente 88564 nodig. Bij de lokale vergelijking waren alle vijf San Andrés-bestanden bytegelijk.

## Raming voor Colombia

Lokale proef: 210.338 bytes in 1,19 s; vier losse Python-processen in samen 0,898 s exclusief ophalen. Per tegel van 6,144 × 8,192 km: 193 × 257 monsters met gedeelde rand, 99.202 bytes. De top mat 350 m. Bij een rekenoppervlak van 1.141.748 km² zijn circa 22.685 volle tegels nodig: 2,25 GB ruwe hoogte en 1,41 uur seriële doorlooptijd, ideaal 5,3 minuten op 16 runners. Dit is een ondergrens zonder randtegels, downloads, wachtrijen, installaties, opslagoverhead of andere lagen. Het eilandbestand met veel zee voorspelt de compressie van het binnenland niet.

Landelijk: maak eerst een manifest op één nationaal metrisch raster, snijd op de landsgrens en groepeer per bronblad. Gebruik voor de Andes int32 in decimeters (4,50 GB) en pas de lezer aan; de eilandconverter weigert overloop. Verwerk circa 128 tegels per batch (circa 178 matrixregels, maximaal 16 tegelijk), niet één runner per tegel. Dedupliqueer downloads per bronversie, gebruik een randpixel uit buurbladen, bewaar checksums en herbouw alleen gewijzigde batches. Houd de werkset onder 14 GB en splits vóór zes uur. Controleer naden ook tussen batches. Meet wegen en gebouwen apart met regionale bulkextracten en bronvermelding, niet met duizenden live API-aanvragen. Gebruik voor landelijke distributie versieopslag buiten Git en tijdelijke Actions-artifacts.
