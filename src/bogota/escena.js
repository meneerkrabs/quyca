import * as T from 'three';
import { suelo, venta } from './plaza.js';

// Losetas de un metro. Las diagonales también coinciden en los cortes de 5 m.
function losas() {
  const vertices = [], colores = [], color = new T.Color();
  for (let z=-27;z<27;z++) for (let x=-27;x<27;x++) {
    const franja = x%6===0 || z%6===0;
    color.set(franja ? 0x947f73 : 0xb9a997).multiplyScalar(.9+.02*Math.abs((x*13+z*7)%9));
    for (const [i,j] of [[0,0],[0,1],[1,0],[1,0],[0,1],[1,1]]) {
      vertices.push(x+i,suelo(x+i,z+j),z+j);
      colores.push(color.r,color.g,color.b);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colores,3));
  g.computeVertexNormals();
  const piso = new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true}));
  piso.name = 'losas';
  return piso;
}

// Cada fachada se construye mirando hacia +z y se gira alrededor de la plaza.
export function escenario() {
  const scene = new T.Scene();
  scene.background = new T.Color(0xb9dbed);
  scene.fog = new T.Fog(0xc8d7dc,35,110);
  const sol = new T.DirectionalLight(0xffedcd,2);
  sol.position.set(-16,25,11);
  scene.add(losas(),sol,new T.HemisphereLight(0xf8fbff,0xe3c3ae,1.8));
  const bloques = [], redondos = [], objeto = new T.Object3D();
  let giro = 0;
  function pieza(x,y,z,w,h,d,color,rx=0,rz=0,lote=bloques) {
    objeto.position.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,giro);
    objeto.rotation.set(rx,giro,rz,'YXZ');
    objeto.scale.set(w,h,d);
    objeto.updateMatrix();
    lote.push([objeto.matrix.clone(),color]);
  }
  const cono = (x,y,z,w,h,color) => pieza(x,y,z,w,h,w,color,0,0,redondos);
  const piedra=0xb59c80, cal=0xffebc3, nogal=0x512d25, vidrio=0x234047, cobre=0x38504a;
  const frente = -26;
  function ventana(x,y,color) {
    pieza(x,y,-25.9,1.55,2.4,.28,color);
    pieza(x,y,-25.72,1.24,2.1,.12,vidrio);
    pieza(x,y,-25.6,.09,2.1,.1,cal);
    pieza(x,y+.28,-25.6,1.25,.1,.1,cal);
    pieza(x,y+1.23,-25.7,1.85,.18,.7,color);
  }
  function casa(x,base,pared,madera) {
    pieza(x,base+2,-30,9,10,8,pared);
    pieza(x,base-.58,-25.93,9,2.3,.22,madera);
    pieza(x,base+1.35,-25.8,1.85,3.8,.34,nogal);
    for (const i of [-2.9,2.9]) ventana(x+i,base+1.9,madera);
    for (const i of [-2.6,0,2.6]) ventana(x+i,base+5.25,madera);
    pieza(x,base+4,-25.38,7.8,.24,1.6,nogal);
    pieza(x,base+5,-24.68,7.8,.13,.14,madera);
    for (let i=-12;i<=12;i++) pieza(x+i*.31,base+4.5,-24.68,.09,1,.09,madera);
    pieza(x,base+7.5,-28,9.1,.34,6.6,0x96442f,.31);
    for (let i=-17;i<=17;i++) pieza(x+i*.26,base+7.68,-28,.17,.16,6.65,i%3 ? 0xc2603c : 0xaa4931,.31);
  }
  for (let i=0;i<6;i++) {
    const x = i*9-22.5;
    casa(x,suelo(x,frente),[cal,0xffcf70,0xf1dfd1][i%3],i%2 ? 0x20665f : 0x832f26);
  }
  // Oriente: dos campanarios, portadas y frontón escalonado.
  giro = -Math.PI/2;
  pieza(0,4,-33,54,15,10,piedra);
  pieza(-5,6,-30,27,17,8,cal);
  for (const x of [-15,5]) {
    pieza(x,9,-28,5.5,23,5,piedra);
    for (const y of [10,14,20]) pieza(x,y,-28,6,.45,6,cal);
    ventana(x,7,cal);
    pieza(x,17,-25.4,2.7,4.7,.3,vidrio);
    for (const i of [-2,2]) pieza(x+i,17,-25.3,.52,6,.6,cal);
    cono(x,22,-28,6,4,cobre);
    pieza(x,24.5,-28,.18,2,.18,nogal);
    pieza(x,24.8,-28,1.35,.17,.18,nogal);
  }
  for (const x of [-10,-5,0]) {
    pieza(x,3,-25.7,3.6,7,.6,piedra);
    pieza(x,3,-25.34,2.9,6.1,.2,nogal);
    ventana(x,10,piedra);
  }
  for (let i=0;i<9;i++) pieza(-5,14+i*.42,-26,16-i*1.78,.44,2,piedra);
  casa(13,suelo(26,13),cal,0x265951);
  casa(22,suelo(26,22),0xffbd63,nogal);
  // Sur: columnata. Occidente: líneas de ventanas y cornisas.
  for (const lado of [Math.PI, Math.PI/2]) {
    giro = lado;
    pieza(0,4,-31,54,16,10,lado===Math.PI ? piedra : 0x9e5942);
    for (const y of [5,11,12]) pieza(0,y,-25.85,54,.36,1.2,cal);
    for (let i=-8;i<=8;i++) {
      ventana(i*3,2,piedra);
      ventana(i*3,8,piedra);
      if (lado===Math.PI) pieza(i*3+1.5,4,-25.1,.85,14,.86,cal);
    }
  }
  giro = 0;
  const base = suelo(0,0);
  for (let i=0;i<3;i++) pieza(0,base+i*.28,0,3.35-i*.54,.5,3.35-i*.54,piedra);
  pieza(0,base+2,0,1.68,2.65,1.68,0x786558);
  pieza(0,base+3.46,0,2,.32,2,cal);
  for (const i of [-1,1]) pieza(i*.22,base+4.2,0,.32,1.3,.35,cobre,0,i*.1);
  pieza(0,base+5.25,0,.86,1.27,.55,cobre);
  pieza(0,base+6.12,0,.49,.59,.48,cobre);
  pieza(.78,base+5.58,0,1.12,.28,.32,cobre,0,.25);
  pieza(-.44,base+5.02,0,.27,1.15,.33,cobre,0,-.18);
  pieza(0,base+4.96,-.46,1.16,1.96,.18,cobre,.25);
  const [x,z] = venta, y = suelo(x,z);
  pieza(x,y+.55,z,1.85,.86,.88,0x1d7e78);
  pieza(x,y+1,z,2,.1,1,cal);
  pieza(x,y+1.23,z,.09,2.42,.09,nogal);
  cono(x,y+2.53,z,3.65,.78,0xe74226);
  cono(x,y+2.73,z,2.23,.46,0xffc247);
  for (let i=0;i<7;i++) pieza(x-.72+i*.24,y+1.13,z+.22,.19,.16,.28,0xf09922);
  for (const [lote,g] of [[bloques,new T.BoxGeometry()],[redondos,new T.ConeGeometry(.5,1,12)]]) {
    const mesh = new T.InstancedMesh(g,new T.MeshLambertMaterial(),lote.length);
    lote.forEach(([m,c],i) => { mesh.setMatrixAt(i,m); mesh.setColorAt(i,new T.Color(c)); });
    scene.add(mesh);
  }
  return scene;
}
