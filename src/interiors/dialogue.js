import { bunks } from './dormitory.js';

// Los letreros y las voces pertenecen al mundo. Los subtítulos se traducen.
export function caption(e,t,humor,seed) {
  const [x,y,z]=e.source;
  const spot=z> -1?t('deur','puerta'):bunks.find(([u])=>u===x)[1]+(y<1?'1':'2');
  const lines={
    snore:t('Ver gesnurk… stil… BRRRR!','Ronquido lejano… silencio… ¡BRRRR!'),
    keys:t('Licht! Sleutels, slippers. «SLAAPT IEDEREEN?»','¡Luz! Llaves, chanclas al piso. «¿YA ESTÁN DORMIDOS?»'),
    bags:t('Al een halfuur geritsel.','Media hora empacando. Crujen las bolsas.')+' '+
      (seed%2?t('«Teo, die blauwe ook?»','«Teo, ¿también la azul?»'):t('«Nico, die blauwe ook?»','«Nico, ¿también la azul?»')),
    slam:t('Deur slaat dicht. En nog eens.','Portazo. Otro portazo.'),
    bunk:humor?t('Gekraak, ademhaling, deken geritsel. «Hé, we zijn hier met acht!» Stilte.',
      'Crujidos, respiración, roce de la cobija. «¡Hermano, somos ocho aquí!» Silencio.'):
      t('Piep. «Morgen die schroef aandraaien.»','Chirrido. «Mañana aprieto ese tornillo». '),
    party:t('Gezang. «Je raadt nooit wie er ook was!»','Cantan a coro. «¡A que no adivinan a quién vimos!»'),
    alarm:t('Wekker. Het bed is leeg.','Alarma. La cama está vacía.'),
    talk:t('Slaappraat. «De krab heeft de sleutel van de bagageband.»','Habla dormido. «El cangrejo tiene la llave de la cinta de equipaje».')
  };
  return e.hour+' · '+spot+' · '+lines[e.kind];
}
export function breakfast(d,t) {
  const truth=d.seed%2?'Teo':'Nico', rumor=d.seed%4<2?'Teo':'Nico';
  const answer={
    talk:t('Onder vier ogen: «Ik koop neusstrips voor vannacht.»','En privado: «Esta noche pruebo las tiras nasales». '),
    joke:t('«Een orkest zonder dirigent!» Dani vraagt een ander bed.','«¡Una orquesta sin director!» Dani pide otra cama.'),
    quiet:t('Je schenkt nog een koffie in.','Te sirves otro café sin decir nada.'),
    gossip:(truth!==rumor?rumor+t(': «Mis! Dat was ',': «¡Yo no fui! Fue ')+truth+'». ':rumor+t(': «Dat had je ook privé kunnen zeggen.» ',': «Me lo podías decir en privado». '))+
      t('«Morgen zet ik de wekker om vijf uur!»','«¡Mañana pongo la alarma a las cinco!»'),
    sorry:t('«Sorry.» «Zand erover. Zelfde bed, geen wekker.»','«Perdón». «Todo bien. Misma cama y sin alarma».')
  };
  return [t('El Tractor: «Heerlijk geslapen. Waarom zo somber?»','El Tractor: «Dormí delicioso. ¿Y esas caras?»'),
    t('Dani van het stapelbed staart naar het ei.','Dani, el de la litera, no levanta la mirada del huevo.'),
    d.noisy?t('Luz roept: «En jij maar kloppen!»','Luz reclama a gritos: «¡Y tú dando golpes!»'):
      t('Luz roept: «Hier slaapt toch niemand!»','Luz reclama a gritos: «¡Aquí no duerme nadie!»'),
    t('De feestgangers slapen door en missen het ontbijt.','Los de la rumba siguen dormidos. Se perdieron el desayuno.'),
    t('Sol fluistert: «Die zakken? Dat was ','Sol susurra: «El de las bolsas fue ')+rumor+'».',
    d.clue && t('Gehoord bij de zakken: ','Pista entre las bolsas: ')+truth+'.',answer[d.choice]].filter(Boolean).join('\n');
}
