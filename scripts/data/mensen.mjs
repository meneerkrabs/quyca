// node scripts/data/mensen.mjs [map met eerder gecontroleerde GLB's]
import { MeshoptSimplifier as S } from 'three/addons/libs/meshopt_simplifier.module.js';
await S.ready;
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const sources = [
  ['HMnuH5geEG', '3746be88-6799-4817-929b-6bc067c47caa'],
  ['XqzeZGB7iU', '9a6a3e55-23ce-4d5c-89bc-7d3f30307ed0'],
  ['zMyPlQXBzq', 'a642af96-e239-4c5f-b50d-7661ff51deec'],
  ['fjHyMd5Wxw', '985eacbf-9dde-44b7-9270-4e35c8400b13'],
];
const frames = 24,
  V = T.Vector3;
// Eigene danscycli na de acht bestaande clips: de wandelcyclus als basis (2 stappen = 2 tellen),
// met heupen, romp en armen per slag ingesteld. Elk model krijgt dezelfde beweging.
const DANCE = {
  cumbia: { bpm: 96, sway: [0.12, 1], bob: 0, arms: 'rustig' },
  salsa: { bpm: 180, sway: [0.08, 2], bob: 0.02, arms: 'beurt' },
  champeta: { bpm: 130, sway: [0.05, 2], bob: 0.06, arms: 'pomp' },
  reggae: { bpm: 76, sway: [0.14, 1], bob: 0, arms: 'los' },
  vallenato: { bpm: 120, sway: [0.1, 1], bob: 0.015, arms: 'hoed' },
};
const clips = ['Idle', 'Walk', 'Run', 'Sitting', 'Sitting', 'Sitting', 'Idle', 'Death', ...Object.keys(DANCE)];
const dance = (name) => DANCE[name] ?? null;
const models = [],
  poses = [];
for (const [id, uuid] of sources) {
  const page = process.argv[2]
    ? readFileSync(`${process.argv[2]}/${id}.htm`, 'utf8')
    : await (await fetch(`https://poly.pizza/m/${id}`)).text();
  if (!page.includes(uuid) || !page.includes('"Licence":"CC0 1.0"') || !page.includes('Quaternius'))
    throw Error(id);
  const data = process.argv[2]
    ? new Uint8Array(readFileSync(`${process.argv[2]}/${id}.glb`)).buffer
    : await (await fetch(`https://static.poly.pizza/${uuid}.glb`)).arrayBuffer();
  const { scene, animations } = await new GLTFLoader().parseAsync(data, '');
  scene.updateMatrixWorld(true);
  const meshes = [];
  scene.traverse((m) => {
    if (m.isSkinnedMesh) meshes.push(m);
  });
  const bones = meshes[0].skeleton.bones;
  const inverse = bones.map((b) => b.matrixWorld.clone().invert());
  const bone = (n) => scene.getObjectByName(n);
  const rest = { Hips: bone('Hips').quaternion.clone(), Head: bone('Head').quaternion.clone() };
  const pos = (n) => bone(n).getWorldPosition(new V());
  const head = pos('Head');
  const vertices = [],
    faces = [];
  for (const m of meshes) {
    const { skinIndex, skinWeight, position } = m.geometry.attributes;
    const offset = vertices.length;
    for (let i = 0; i < position.count; i++) {
      const v = m.getVertexPosition(i, new V()).applyMatrix4(m.matrixWorld);
      const [a, b] = [0, 1, 2, 3]
        .map((j) => [skinWeight.getComponent(i, j), skinIndex.getComponent(i, j)])
        .sort((a, b) => b[0] - a[0]);
      const part =
        { Skin: 0, Shirt: 1, Dress: 1, Pants: 2, Hair: 3, HairBase: 3, Hair2: 3, Eyes: 4 }[m.material.name] ?? 5;
      vertices.push([
        ...v.toArray().map((x) => Math.round(x * 1000)),
        a[1],
        b[1],
        Math.round((255 * b[0]) / (a[0] + b[0])),
        part,
      ]);
    }
    for (const i of m.geometry.index.array) faces.push(offset + i);
  }
  // Las dubbele hoekpunten, behoud de silhouetten en gebruik dezelfde animatierijen.
  const positions = new Float32Array(vertices.flatMap((v) => v.slice(0, 3).map((x) => x / 1000)));
  const weld = S.generatePositionRemap(positions, 3);
  const [simple] = S.simplify(
    Uint32Array.from(faces, (j) => weld[j]),
    positions,
    3,
    960,
    1,
    ['Sparse', 'Permissive'],
  );
  const used = [...new Set(simple)],
    map = new Map(used.map((v, i) => [v, i]));
  const low = [used.flatMap((i) => vertices[i]), Array.from(simple, (i) => map.get(i))];
  // Lichtpuntjes en mondlijn, meegedraaid met het hoofd.
  const female = models.length === 1 || models.length === 2;
  function detail(g, part) {
    const p = g.attributes.position,
      start = vertices.length;
    for (let i = 0; i < p.count; i++)
      vertices.push([
        ...new V()
          .fromBufferAttribute(p, i)
          .toArray()
          .map((x) => Math.round(x * 1000)),
        7,
        0,
        0,
        part,
      ]);
    for (const i of g.index.array) faces.push(start + i);
  }
  for (const s of [-1, 1]) {
    detail(
      new T.SphereGeometry(0.0085, 5, 3).translate(
        0.106 * s - 0.008,
        female ? 4.293 : 4.483,
        female ? 0.389 : 0.419,
      ),
      5,
    );
    detail(
      new T.SphereGeometry(1, 6, 3)
        .scale(0.041, 0.008, 0.009)
        .rotateY(0.32 * s)
        .rotateZ(0.09 * s)
        .translate(0.034 * s, female ? 4.074 : 4.266, female ? 0.411 : 0.435),
      6,
    );
  }
  console.log(id, faces.length / 3, low[1].length / 3);
  models.push({ head: head.toArray(), levels: [[vertices.flat(), faces], low] });
  // Richt het bot in wereldruimte naar het doel, met behoud van de bestaande twist.
  function aim(from, to, target) {
    const b = bone(from),
      q = b.parent.getWorldQuaternion(new T.Quaternion());
    const delta = new T.Quaternion().setFromUnitVectors(
      pos(to).sub(pos(from)).normalize(),
      target.sub(pos(from)).normalize(),
    );
    b.quaternion.premultiply(q.clone().invert().multiply(delta).multiply(q));
    b.updateMatrixWorld(true);
  }
  // Draai een bot in wereldruimte met behoud van de bestaande twist.
  function turn(name, x, y, z) {
    const b = bone(name),
      q = b.parent.getWorldQuaternion(new T.Quaternion());
    const delta = new T.Quaternion().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
    b.quaternion.premultiply(q.clone().invert().multiply(delta).multiply(q));
    b.updateMatrixWorld(true);
  }
  function arms(style, t, hip) {
    const s = Math.sin(t * Math.PI * 2),
      c = Math.sin(t * Math.PI * 4);
    const up = { x: 0.62, y: 3.95, z: 0.38 },
      mid = { x: 0.74, y: 3.1, z: 0.36 },
      low = { x: 0.7, y: 2.85, z: 0.3 };
    const target = (side, k) => new V(side * k.x, k.y + hip.y - 2.1, k.z);
    for (const [side, name] of [[1, 'L'], [-1, 'R']]) {
      let wrist, elbow;
      if (style === 'rustig') {
        wrist = target(side, { x: 0.58, y: 2.75, z: 0.38 + 0.12 * s * side });
        elbow = target(side, { x: 0.95, y: 3.15, z: 0.05 });
      } else if (style === 'beurt') {
        const raised = (side === 1 ? c : -c) > 0;
        wrist = target(side, raised ? { x: 0.5, y: 4.05, z: 0.42 } : mid);
        elbow = target(side, raised ? { x: 0.95, y: 3.35, z: 0.1 } : { x: 0.9, y: 3.2, z: 0.05 });
      } else if (style === 'pomp') {
        const raised = (side === 1 ? c : -c) > 0;
        wrist = target(side, raised ? up : { x: 0.72, y: 2.95, z: 0.22 });
        elbow = target(side, { x: 0.98, y: 3.3, z: 0.0 });
      } else if (style === 'los') {
        wrist = target(side, { x: 0.74, y: 2.7, z: 0.3 + 0.15 * Math.sin(t * Math.PI * 2 + side) });
        elbow = target(side, { x: 0.92, y: 3.2, z: -0.02 });
      } else {
        const raised = side === -1 && c > 0;
        wrist = target(side, raised ? { x: 0.52, y: 4.0, z: 0.4 } : side === -1 ? low : { x: 0.66, y: 2.95, z: 0.32 + 0.1 * s });
        elbow = target(side, raised ? { x: 0.95, y: 3.35, z: 0.1 } : { x: 0.9, y: 3.2, z: 0.03 });
      }
      aim('UpperArm' + name, 'LowerArm' + name, elbow);
      aim('LowerArm' + name, 'Palm' + name, wrist);
      aim('Palm' + name, 'MiddleHand' + name, wrist.clone().add(new V(side * 0.02, -0.1, 0.2)));
    }
  }
  for (const [clip, name] of clips.entries()) {
    const d = dance(name);
    const mixer = new T.AnimationMixer(scene);
    const anim = animations.find((a) => a.name.endsWith('_' + (d ? 'Walk' : name)));
    mixer.clipAction(anim).play();
    for (let f = 0; f < frames; f++) {
      const t = f / frames,
        seated = name === 'Sitting';
      mixer.setTime(
        anim.duration * (seated ? 0.45 + 0.18 * Math.sin(t * Math.PI * 2) : clip === 7 ? 0.999 * t : t),
      );
      scene.updateMatrixWorld(true);
      const hip = pos('UpperLegL');
      // Tijdens grondcontact moet de voet precies de wereldverplaatsing opheffen.
      if (clip === 1 || clip === 2 || d)
        for (const side of ['L', 'R']) {
          const run = clip === 2,
            left = side === 'L';
          const center = run ? (left ? 18 : 6) : left ? 11 : 23;
          const delta = ((f - center + 36) % 24) - 12;
          const weight = T.MathUtils.clamp((run ? 4 : 6) - Math.abs(delta), 0, 1);
          if (!weight) continue;
          const foot = bone('Foot' + side),
            target = pos(foot.name);
          target.z = T.MathUtils.lerp(target.z, (run ? 0.3 : 0.05) - (delta * (run ? 9.6 : 4.7)) / frames, weight);
          foot.position.copy(foot.parent.worldToLocal(target));
          foot.updateMatrixWorld(true);
        }
      if (clip === 4 || clip === 5)
        for (const side of ['L', 'R']) {
          const s = side === 'L' ? 1 : -1,
            bike = clip === 5;
          const wrist = new V(s * (bike ? 0.84 : 0.49), hip.y + 0.96, hip.z + 1.12);
          aim('UpperArm' + side, 'LowerArm' + side, new V(0.78 * s, hip.y + 0.87, hip.z + 0.37));
          aim('LowerArm' + side, 'Palm' + side, wrist);
          aim('Palm' + side, 'MiddleHand' + side, wrist.clone().add(new V(0, -0.12, 0.23)));
          if (bike) {
            aim('UpperLeg' + side, 'LowerLeg' + side, new V(0.78 * s, hip.y - 0.19, hip.z + 0.85));
            const foot = bone('Foot' + side);
            foot.position.copy(foot.parent.worldToLocal(new V(0.78 * s, hip.y - 1.32, hip.z + 0.62)));
            foot.updateMatrixWorld(true);
          }
        }
      if (clip === 6) {
        aim('UpperArmR', 'LowerArmR', new V(-1.2, 3.86, 0.3));
        aim('LowerArmR', 'PalmR', new V(-1.1 + 0.38 * Math.sin(t * Math.PI * 4), 4.72, 0.52));
        aim('PalmR', 'MiddleHandR', pos('PalmR').add(new V(0.16 * Math.sin(t * Math.PI * 4), 0.3, 0.04)));
      }
      if (d) {
        const [amount, perLoop] = d.sway,
          w = t * Math.PI * 2 * perLoop;
        // Hips en Head hebben geen track in de wandelanimatie: zet ze eerst terug, anders stapelt de draai zich per frame op.
        for (const n of ['Hips', 'Head']) bone(n).quaternion.copy(rest[n]);
        scene.updateMatrixWorld(true);
        turn('Hips', 0.03 * Math.sin(w * 2), 0, amount * Math.sin(w));
        turn('Torso', 0.05 * Math.sin(w * 2) + (d.bob ? 0.06 : 0), 0, -amount * 0.5 * Math.sin(w));
        turn('Head', 0, 0.12 * Math.sin(w), amount * 0.3 * Math.sin(w));
        if (d.bob) {
          const body = bone('Body');
          body.position.copy(body.parent.worldToLocal(pos('Body').add(new V(0, -d.bob * Math.abs(Math.sin(w)), 0))));
          body.updateMatrixWorld(true);
        }
        arms(d.arms, t, hip);
      }
      const shift = new T.Matrix4().makeTranslation(0, 0, seated ? -hip.z : 0);
      bones.forEach((b, i) => {
        const e = shift.clone().multiply(b.matrixWorld).multiply(inverse[i]).transpose().elements;
        for (const x of e.slice(0, 12)) poses.push(Math.round(x * 4096));
      });
    }
    mixer.stopAllAction();
    scene.updateMatrixWorld(true);
  }
}
mkdirSync('data/modellen', { recursive: true });
// Lengte header (u32 LE), JSON, dan de gepakte tabellen zonder JSON-getallen in de browser.
const chunks = [Buffer.from(Int16Array.from(poses).buffer)];
for (const model of models)
  model.levels = model.levels.map(([v, i]) => {
    chunks.push(Buffer.from(Int16Array.from(v).buffer), Buffer.from(Uint16Array.from(i).buffer));
    return [v.length, i.length];
  });
const header = Buffer.from(JSON.stringify({ frames, models, count: poses.length }));
const size = Buffer.alloc(4);
size.writeUInt32LE(header.length);
writeFileSync(
  'data/modellen/mensen.bin',
  gzipSync(Buffer.concat([size, header, Buffer.alloc(header.length % 2), ...chunks]), { level: 9 }),
);
