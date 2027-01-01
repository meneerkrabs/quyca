"""Comprueba DISENO.md: citas, cobertura y guiones largos. Con --red prueba también los enlaces.

Uso: python3 docs/territorios/verificar.py [--red]
"""
import pathlib
import re
import subprocess
import sys

AQUI = pathlib.Path(__file__).parent
texto = (AQUI / "DISENO.md").read_text(encoding="utf-8")
cuerpo, fuentes = texto.split("## 9. Fuentes", 1)
errores = []

numeros = re.findall(r"^(\d+)\. ", fuentes, re.M)
repetidos = sorted({n for n in numeros if numeros.count(n) > 1}, key=int)
if repetidos:
    errores.append(f"fuentes duplicadas: {repetidos}")
definidas = dict(re.findall(r"^(\d+)\. .*?(https?://\S+)$", fuentes, re.M))
usadas = set(re.findall(r"\[(\d+)(?:, PDF[^\]]*)?\]", cuerpo))
if usadas - set(definidas):
    errores.append(f"citas sin fuente: {sorted(usadas - set(definidas), key=int)}")
if set(definidas) - usadas:
    errores.append(f"fuentes sin uso: {sorted(set(definidas) - usadas, key=int)}")

for archivo in AQUI.glob("*.md"):
    if re.search("[\u2013\u2014]", archivo.read_text(encoding="utf-8")):
        errores.append(f"guion largo en {archivo.name}")

# Tres personajes por pueblo de la Sierra (#196).
for pueblo in ("Kogui", "Arhuaco", "Wiwa", "Kankuamo"):
    bloque = re.search(rf"^\*\*{pueblo}\*\*\n(.*?)(?=^\*\*|^###)", cuerpo, re.M | re.S)
    filas = re.findall(r"^\| \w+, \d+ \|", bloque.group(1), re.M) if bloque else []
    if len(filas) < 3:
        errores.append(f"{pueblo}: {len(filas)} personajes")

# Toda fila de reglas reales lleva cita o declara que no se encontró norma.
for titulo in ("### 3.3", "### 4.3"):
    seccion = re.search(rf"^{re.escape(titulo)} .*?(?=^##|\Z)", cuerpo, re.M | re.S)
    filas = re.findall(r"^\|.*\|$", seccion.group(), re.M) if seccion else []
    if len(filas) < 3:  # encabezado, separador y al menos una regla
        errores.append(f"falta la tabla de {titulo}")
    for fila in filas[2:]:
        if not re.search(r"\[\d+\]", fila):
            errores.append(f"regla sin fuente: {fila[:60]}")

print(f"{len(definidas)} fuentes, {len(usadas)} citadas")

if "--red" in sys.argv:
    agente = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/126 Safari/537.36"
    for numero, url in definidas.items():
        orden = ["curl", "-sSL", "-m", "60", "-A", agente, "-o", "/dev/null", "-w", "%{http_code}", url]
        resultado = subprocess.run(orden, capture_output=True, text=True)
        codigo = resultado.stdout
        print(numero, codigo, url)
        # curl puede dar 200 y aun así fallar, por ejemplo con una descarga cortada.
        if codigo != "200" or resultado.returncode:
            errores.append(f"enlace {numero}: {codigo}, curl {resultado.returncode}")

print("\n".join(errores) or "OK")
sys.exit(bool(errores))
