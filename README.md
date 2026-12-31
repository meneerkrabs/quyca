# Chyquy

Een open wereld van Colombia in de browser, zonder eigen spelserver. *Chyquy* is Muysccubun voor priester.

**Status:** eerste proef. Alleen de rechtstreekse verbinding tussen spelers bestaat al; er is nog geen spelwereld.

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
npm run test:p2p   # vereist Google Chrome en internet
```

## Regels voor deze repo

Alleen eigen code en data die we mogen verspreiden, met bronvermelding. `npm run guard` controleert dat bij elke push.
