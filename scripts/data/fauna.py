"""Genera un resumen regional sin fotos, localidades ni registros individuales."""
import json
from datetime import datetime, timezone
from pathlib import Path
from time import sleep
from urllib.parse import urlencode
from urllib.request import urlopen

# Selección y hábitats editoriales; no inferimos abundancia ni origen de los conteos.
ISLA = [
    ("Cnemidophorus espeuti", "lobito isleño", "arena y caminos soleados", "lobito"),
    ("Anolis concolor", "anolis de San Andrés", "troncos y paredes", "anolis"),
    ("Ctenosaura similis", "iguana negra", "rocas y claros secos", "iguanaNegra"),
    ("Iguana iguana", "iguana verde", "árboles y jardines", "leguaan"),
    ("Pelecanus occidentalis", "pelícano pardo", "bahías y muelles", "pelikaan"),
    ("Fregata magnificens", "fragata magnífica", "aire sobre la costa", "fregatvogel"),
    ("Patagioenas leucocephala", "paloma coroniblanca", "bosque y manglar", "sin modelo"),
    ("Coereba flaveola", "mielero común", "jardines y matorral", "sin modelo"),
    ("Cardisoma guanhumi", "cangrejo azul", "suelo húmedo costero", "krab (genérico)"),
    ("Pterois volitans", "pez león", "arrecifes", "lion"),
    ("Oreaster reticulatus", "estrella cojín", "fondos arenosos", "sin modelo"),
]
LICENCIAS = {"CC0_1_0": "CC0 1.0", "CC_BY_4_0": "CC BY 4.0"}
BASE = "https://api.gbif.org/v1/"
CONJUNTOS = {
    "iNaturalist": "50c9509d-22c7-4a22-a47d-8c48425ef4a7",
    "SIMAC": "a6bc8ba7-1489-4724-8e72-fd5d0325a9c4",
}
# Distribución natural de ambas iguanas: evaluaciones UICN 174481 y 174480.
INTRODUCIDAS = {"Pterois volitans"}


def consultar(ruta):
    with urlopen(BASE + ruta, timeout=40) as respuesta:
        return json.load(respuesta)


def generar(region, latitud, longitud, seleccion):
    fecha = datetime.now(timezone.utc).date().isoformat()
    citas = {}
    for nombre, clave in CONJUNTOS.items():
        citas[nombre] = consultar("dataset/" + clave)["citation"]["text"]
        sleep(1)
    especies = []
    for especie, nombre, habitat, modelo in seleccion:
        sleep(1)
        fuente = "SIMAC" if especie == "Pterois volitans" else "iNaturalist"
        parametros = dict(decimalLatitude=latitud, decimalLongitude=longitud,
                          datasetKey=CONJUNTOS[fuente], occurrenceStatus="PRESENT", scientificName=especie,
                          license=list(LICENCIAS), limit=0, facet=["month", "license"])
        datos = consultar("occurrence/search?" + urlencode(parametros, doseq=True))
        facetas = {f["field"]: [c["name"] for c in f["counts"]] for f in datos["facets"]}
        print(especie, datos["count"], flush=True)
        if not datos["count"] or not facetas["MONTH"] or not facetas["LICENSE"]:
            raise ValueError(f"Sin registros admisibles: {especie}")
        especies.append(dict(especie=especie, nombre=nombre, habitat=habitat,
                             origen="introducida" if especie in INTRODUCIDAS else "nativa",
                             modelo=modelo, fuente=fuente, meses=sorted(map(int, facetas["MONTH"])),
                             licencias=[LICENCIAS[k] for k in sorted(facetas["LICENSE"])]))
    salida = dict(region=region, bron="; ".join(citas), citas=citas, consulta=fecha, licentie="CC0 1.0 / CC BY 4.0 según especie",
                  meses="Meses con observaciones, no temporada de presencia.", especies=especies)
    archivo = Path(__file__).resolve().parents[2] / "data" / region / "fauna.json"
    archivo.write_text(json.dumps(salida, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    generar("san-andres", "12.47,12.61", "-81.75,-81.66", ISLA)
