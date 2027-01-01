"""Agregados nacionales de zonas desde un PBF local de OpenStreetMap.

Uso: python scripts/zonas/agregados.py CO.OSM.PBF [SALIDA.JSON]

Lee el PBF en streaming con pyosmium, sin red y sin cargar el país en memoria.
Solo publica totales por categoría, geometría estructural y superposición
explícita. No guarda identificadores, nombres, contactos ni ubicaciones.
La fecha sale únicamente de la cabecera del PBF y el SHA-256 se calcula del
archivo. La fuente es una suposición fija: el script declara el extracto de
Geofabrik de Colombia, con atribución a OpenStreetMap y licencia ODbL 1.0, pero
no comprueba de dónde viene el archivo que recibe.
"""
import argparse
import hashlib
import json
from pathlib import Path

import osmium

from reglas import CATEGORIAS, CLAVES, Agregado, via_cerrada

# Suposición fija sobre el PBF recibido: no se deduce del archivo. Solo la
# fecha de la cabecera y el SHA-256 se leen; con otro extracto no corresponde.
FUENTE = {
    'proveedor': 'Geofabrik',
    'url': 'https://download.geofabrik.de/south-america/colombia-latest.osm.pbf',
    'archivo': 'colombia-latest.osm.pbf',
    'atribucion': '© OpenStreetMap contributors',
    'licencia': 'ODbL 1.0',
    'url_licencia': 'https://www.openstreetmap.org/copyright',
}

LIMITES = [
    'Recuento de elementos OSM con la etiqueta exacta; no son lugares únicos ni superficies y pueden incluir objetos repetidos o mal etiquetados.',
    'La geometría es la estructura del elemento (nodo, vía abierta, vía cerrada, relación); no se resuelven anillos, áreas, intersecciones ni contención.',
    'Una vía cerrada tiene al menos cuatro nodos y el mismo nodo al inicio y al final; no se valida que forme un área correcta.',
    'El type de una relación es texto libre y se agrupa en una lista fija (multipolygon, boundary, site); cualquier otro valor cuenta como otro y la ausencia como sin_tipo.',
    'La superposición explícita cuenta etiquetas simultáneas de las cinco categorías en el mismo elemento; no mide superposición geométrica.',
    'No se leen ni infieren condiciones de acceso, horarios, uso público ni permisos.',
    'No se publican identificadores, nombres, contactos, coordenadas ni ubicaciones individuales.',
    'La fuente es una suposición fija: se declara el extracto de Geofabrik de Colombia sin comprobar el archivo recibido. Solo la fecha de la cabecera y el SHA-256 se leen del PBF; con otro extracto la declaración no corresponde. No se usan otras fuentes ni integración con el juego.',
    'La fecha procede solo de la cabecera del PBF y el SHA-256 del archivo; no se fija manualmente una hora de extracción.',
]


def fecha_cabecera(cabecera):
    """Toma la fecha del PBF desde su cabecera, sin valor manual de reserva."""
    for clave in ('osmosis_replication_timestamp', 'timestamp'):
        valor = cabecera.get(clave)
        if valor:
            return valor
    raise ValueError('El PBF no trae fecha en la cabecera')


def sha256_archivo(ruta):
    digest = hashlib.sha256()
    with open(ruta, 'rb') as archivo:
        for bloque in iter(lambda: archivo.read(1024 * 1024), b''):
            digest.update(bloque)
    return digest.hexdigest()


class Lector(osmium.SimpleHandler):
    """Recorre nodos, vías y relaciones sin conservar datos individuales."""

    def __init__(self, agregado):
        super().__init__()
        self.agregado = agregado

    @staticmethod
    def relevantes(obj):
        if len(obj.tags) == 0:
            return None
        valores = {}
        for clave in CLAVES:
            valor = obj.tags.get(clave)
            if valor is not None:
                valores[clave] = valor
        return valores or None

    def node(self, obj):
        if len(obj.tags) == 0:
            return
        valores = self.relevantes(obj)
        if valores:
            self.agregado.anotar('node', valores)

    def way(self, obj):
        if len(obj.tags) == 0:
            return
        valores = self.relevantes(obj)
        if not valores:
            return
        self.agregado.anotar(
            'way',
            valores,
            cerrada=via_cerrada([nodo.ref for nodo in obj.nodes]),
        )

    def relation(self, obj):
        if len(obj.tags) == 0:
            return
        valores = self.relevantes(obj)
        if valores:
            self.agregado.anotar('relation', valores, tipo_relacion=obj.tags.get('type'))


def agregar_pbf(ruta):
    ruta = Path(ruta)
    with osmium.io.Reader(str(ruta)) as lector:
        fecha = fecha_cabecera(lector.header())
    agregado = Agregado()
    Lector(agregado).apply_file(str(ruta), locations=False)
    resultado = {
        'version': 1,
        'fuente': dict(FUENTE, fecha_cabecera_pbf=fecha, sha256=sha256_archivo(ruta)),
    }
    resultado.update(agregado.resultado())
    resultado['limites'] = list(LIMITES)
    return resultado


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('pbf', type=Path, help='PBF local de Colombia, solo lectura')
    cli.add_argument('salida', nargs='?', type=Path, help='JSON de agregados a escribir')
    args = cli.parse_args()
    resultado = agregar_pbf(args.pbf)
    texto = json.dumps(resultado, ensure_ascii=False, indent=2) + '\n'
    if args.salida:
        args.salida.parent.mkdir(parents=True, exist_ok=True)
        args.salida.write_text(texto, encoding='utf-8')
        print(json.dumps({
            'archivo': str(args.salida),
            'elementos_unicos': resultado['elementos_unicos'],
            'superposicion_explicita': resultado['superposicion_explicita']['elementos'],
        }, ensure_ascii=False))
    else:
        print(texto, end='')


if __name__ == '__main__':
    main()
