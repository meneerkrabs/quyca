"""Cajas conservadoras, sin nombres ni identificadores."""
import osmium, sys, json
from pathlib import Path

def restringido(t):
    return (t.get('amenity') in ('prison','detention_centre') or t.get('military') is not None or
            t.get('landuse')=='military' or t.get('building') in ('military','prison'))

class Relaciones(osmium.SimpleHandler):
    def relation(self,r):
        if restringido(r.tags): vias.update(m.ref for m in r.members if m.type=='w')

class Zonas(osmium.SimpleHandler):
    def node(self,n):
        if restringido(n.tags): cajas.append([n.location.lon,n.location.lat]*2)
    def way(self,w):
        if w.id in vias or restringido(w.tags):
            a,b = zip(*[(n.lon,n.lat) for n in w.nodes])
            cajas.append([min(a),min(b),max(a),max(b)])

vias,cajas=set(),[]
Relaciones().apply_file(sys.argv[1])
Zonas().apply_file(sys.argv[1],locations=True,idx='flex_mem')
Path(sys.argv[2],'excluir.json').write_text(json.dumps(cajas))
print(len(cajas))
