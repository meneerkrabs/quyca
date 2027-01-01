#!/usr/bin/env python3
"""Recuentos agregados de place=island e islet en un PBF local de Colombia.

Uso:
  python contar.py RUTA/CO.OSM.PBF
  python contar.py --entrada-json    (solo pruebas sin PBF; lee JSON sintético por la entrada estándar)

Solo lee el PBF local, sin red. Comprueba la fecha en la cabecera del PBF y calcula la
SHA-256 del archivo. No imprime nombres, identificadores, posiciones ni límites, y no
afirma nada sobre accesos. La presencia de nombre se decide únicamente con la clave
exacta 'name' en las etiquetas.

La salida de --entrada-json se marca como sintética (sintetico=true, fuente=sintetico),
no reclama la fuente Geofabrik ni la licencia de los datos reales, ignora cualquier campo
'archivo' de la entrada e informa siempre prueba.osm.pbf. La fecha y el SHA se validan con
las mismas reglas en ambos modos, y los mensajes de error nunca incluyen rutas ni valores
recibidos.
"""
import hashlib
import json
import os
import re
import sys
from datetime import datetime

FUENTE = "Geofabrik"
URL_FUENTE = "https://download.geofabrik.de/south-america/colombia.html"
PUBLICADOR = "Geofabrik GmbH"
ATRIBUCION = "© OpenStreetMap contributors"
URL_ATRIBUCION = "https://www.openstreetmap.org/copyright"
LICENCIA = "ODbL 1.0"
URL_LICENCIA = "https://opendatacommons.org/licenses/odbl/1-0/"

# Modo de prueba: la entrada es sintética y nunca se presenta como el extracto real.
ARCHIVO_PRUEBA = "prueba.osm.pbf"
FUENTE_SINTETICA = "sintetico"

SHA256 = re.compile(r"[0-9a-f]{64}")
FECHA_UTC = re.compile(r"(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z", re.ASCII)
FORMATO_FECHA = "AAAA-MM-DDTHH:MM:SSZ"

LUGARES = ("island", "islet")
CATEGORIAS = ("nodo", "via_abierta", "via_cerrada", "relacion_multipoligono")


class ErrorDeUso(Exception):
    pass


def validar_fecha(fecha):
    """Acepta solo un instante UTC estricto y real, con el formato de la cabecera de osmosis."""
    partes = FECHA_UTC.fullmatch(fecha) if isinstance(fecha, str) else None
    if not partes:
        raise ErrorDeUso(f"La cabecera no trae una fecha UTC con formato {FORMATO_FECHA}")
    try:
        datetime(*(int(parte) for parte in partes.groups()))
    except ValueError as error:
        raise ErrorDeUso("La cabecera no trae una fecha UTC real") from error
    return fecha


def validar_sha256(resumen):
    """Acepta solo 64 caracteres hexadecimales en minúscula: sin signo, espacios ni otro texto."""
    if not isinstance(resumen, str) or not SHA256.fullmatch(resumen):
        raise ErrorDeUso("La cabecera no trae un sha256 de 64 caracteres hexadecimales en minúscula")
    return resumen


def validar_cabecera(cabecera):
    """Las mismas reglas para la cabecera del PBF real y para la cabecera de prueba."""
    return validar_fecha(cabecera.get("timestamp")), validar_sha256(cabecera.get("sha256"))


def balance_vacio():
    return {
        lugar: {
            categoria: {"total": 0, "con_nombre": 0, "sin_nombre": 0}
            for categoria in CATEGORIAS
        }
        for lugar in LUGARES
    }


def clasificar(elemento):
    tags = elemento.get("tags") or {}
    lugar = tags.get("place")
    if lugar not in LUGARES:
        return None
    tipo = elemento.get("tipo")
    if tipo == "nodo":
        categoria = "nodo"
    elif tipo == "via":
        nodos = elemento.get("nodos") or []
        cerrada = len(nodos) >= 2 and nodos[0] == nodos[-1]
        categoria = "via_cerrada" if cerrada else "via_abierta"
    elif tipo == "relacion":
        if tags.get("type") != "multipolygon":
            return None
        categoria = "relacion_multipoligono"
    else:
        return None
    return lugar, categoria, "name" in tags


def anotar(balance, elemento):
    clasificado = clasificar(elemento)
    if not clasificado:
        return
    lugar, categoria, con_nombre = clasificado
    fila = balance[lugar][categoria]
    fila["total"] += 1
    fila["con_nombre" if con_nombre else "sin_nombre"] += 1


def totalizar(balance):
    totales = {
        categoria: {"total": 0, "con_nombre": 0, "sin_nombre": 0}
        for categoria in CATEGORIAS
    }
    general = {"total": 0, "con_nombre": 0, "sin_nombre": 0}
    for lugar in LUGARES:
        for categoria in CATEGORIAS:
            fila = balance[lugar][categoria]
            suma = totales[categoria]
            for clave in ("total", "con_nombre", "sin_nombre"):
                suma[clave] += fila[clave]
                general[clave] += fila[clave]
    totales["general"] = general
    return totales


def informe(cabecera, balance, sintetico):
    """Cifras y metadatos. La fuente y la licencia reales solo se informan para el PBF real."""
    salida = {
        "conjunto": "islotes",
        "ambito": "Colombia",
        "sintetico": sintetico,
        "fuente": FUENTE_SINTETICA if sintetico else FUENTE,
    }
    if not sintetico:
        salida.update({
            "url_fuente": URL_FUENTE,
            "publicador": PUBLICADOR,
            "atribucion": ATRIBUCION,
            "url_atribucion": URL_ATRIBUCION,
            "licencia": LICENCIA,
            "url_licencia": URL_LICENCIA,
        })
    salida.update({
        "archivo": cabecera["archivo"],
        "fecha_pbf": cabecera["timestamp"],
        "sha256": cabecera["sha256"],
        "recuentos": balance,
        "total": totalizar(balance),
    })
    return salida


def sha256_archivo(ruta):
    resumen = hashlib.sha256()
    with open(ruta, "rb") as archivo:
        for bloque in iter(lambda: archivo.read(1024 * 1024), b""):
            resumen.update(bloque)
    return resumen.hexdigest()


def fecha_de_cabecera(osmium, ruta):
    lector = osmium.io.Reader(ruta)
    try:
        cabecera = lector.header()
        fecha = cabecera.get("osmosis_replication_timestamp") or cabecera.get("timestamp")
    finally:
        lector.close()
    if not fecha:
        raise ErrorDeUso("El PBF no trae fecha en la cabecera")
    return fecha


def procesar_pbf(ruta):
    if not os.path.isfile(ruta):
        raise ErrorDeUso("No existe el PBF indicado")
    try:
        import osmium
    except ImportError as error:
        raise ErrorDeUso("Falta pyosmium para leer el PBF") from error
    cabecera = {
        "archivo": os.path.basename(ruta),
        "timestamp": fecha_de_cabecera(osmium, ruta),
        "sha256": sha256_archivo(ruta),
    }
    validar_cabecera(cabecera)
    balance = balance_vacio()

    class Manejador(osmium.SimpleHandler):
        def node(self, o):
            if o.tags.get("place") in LUGARES:
                anotar(balance, {"tipo": "nodo", "tags": dict(o.tags)})

        def way(self, o):
            if o.tags.get("place") not in LUGARES:
                return
            cantidad = len(o.nodes)
            if cantidad >= 2:
                nodos = [o.nodes[0].ref, o.nodes[-1].ref]
            elif cantidad == 1:
                nodos = [o.nodes[0].ref]
            else:
                nodos = []
            anotar(balance, {"tipo": "via", "tags": dict(o.tags), "nodos": nodos})

        def relation(self, o):
            if o.tags.get("place") in LUGARES and o.tags.get("type") == "multipolygon":
                anotar(balance, {"tipo": "relacion", "tags": dict(o.tags)})

    Manejador().apply_file(ruta, locations=False)
    return informe(cabecera, balance, sintetico=False)


def procesar_fixture(flujo):
    try:
        datos = json.load(flujo)
    except json.JSONDecodeError as error:
        raise ErrorDeUso("La entrada no es JSON válido") from error
    if not isinstance(datos, dict):
        raise ErrorDeUso("La entrada JSON debe ser un objeto")
    cabecera = datos.get("cabecera")
    if not isinstance(cabecera, dict):
        raise ErrorDeUso("Falta la cabecera de prueba")
    # El campo 'archivo' de la entrada se ignora: la salida de prueba es sintética y fija.
    prueba = {
        "archivo": ARCHIVO_PRUEBA,
        "timestamp": cabecera.get("timestamp"),
        "sha256": cabecera.get("sha256"),
    }
    validar_cabecera(prueba)
    elementos = datos.get("elementos")
    if not isinstance(elementos, list):
        raise ErrorDeUso("La entrada JSON no trae la lista de elementos")
    balance = balance_vacio()
    for elemento in elementos:
        if not isinstance(elemento, dict):
            raise ErrorDeUso("Cada elemento de prueba debe ser un objeto")
        anotar(balance, elemento)
    return informe(prueba, balance, sintetico=True)


def main(argv):
    try:
        sys.stderr.reconfigure(encoding="utf-8")
        sys.stdout.reconfigure(encoding="utf-8")
        if len(argv) == 2 and argv[1] == "--entrada-json":
            salida = procesar_fixture(sys.stdin)
        elif len(argv) == 2 and not argv[1].startswith("--"):
            salida = procesar_pbf(argv[1])
        else:
            raise ErrorDeUso("Uso: contar.py RUTA/CO.OSM.PBF o contar.py --entrada-json")
        sys.stdout.write(json.dumps(salida, ensure_ascii=False, indent=2) + "\n")
        sys.stdout.flush()
    except ErrorDeUso as error:
        sys.stderr.write(f"Error: {error}\n")
        return 2
    except Exception as error:
        # El mensaje de la excepción puede incluir la ruta o el valor recibido: no se escribe.
        sys.stderr.write(f"Error inesperado al procesar la entrada ({type(error).__name__})\n")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
