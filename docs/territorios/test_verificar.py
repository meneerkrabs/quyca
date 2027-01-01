"""Pruebas de verificar.py sobre copias temporales. Sin red: curl se sustituye por un programa falso.

Uso: python3 -B docs/territorios/test_verificar.py
"""
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

AQUI = pathlib.Path(__file__).resolve().parent


class Verificar(unittest.TestCase):
    def setUp(self):
        temporal = tempfile.TemporaryDirectory()
        self.addCleanup(temporal.cleanup)
        self.raiz = pathlib.Path(temporal.name)
        for nombre in ("DISENO.md", "LUGARES_OSM.md", "verificar.py"):
            shutil.copy(AQUI / nombre, self.raiz)
        self.diseno = self.raiz / "DISENO.md"

    def cambiar(self, patron, reemplazo):
        texto = self.diseno.read_text(encoding="utf-8")
        nuevo, veces = re.subn(patron, lambda _: reemplazo, texto, count=1, flags=re.M | re.S)
        self.assertEqual(veces, 1, "la prueba no encontró qué cambiar")
        self.diseno.write_text(nuevo, encoding="utf-8")

    def ejecutar(self, *args, curl="exit 99"):
        carpeta = self.raiz / "bin"
        carpeta.mkdir(exist_ok=True)
        falso = carpeta / "curl"
        falso.write_text(f"#!/bin/sh\n{curl}\n", encoding="utf-8")
        falso.chmod(0o755)
        # Solo la carpeta del curl falso en PATH: el real no se puede ejecutar.
        entorno = {**os.environ, "PATH": str(carpeta)}
        return subprocess.run([sys.executable, "-B", str(self.raiz / "verificar.py"), *args],
                              capture_output=True, text=True, env=entorno)

    def rechaza(self, resultado, mensaje):
        self.assertEqual(resultado.returncode, 1, resultado.stdout + resultado.stderr)
        self.assertIn(mensaje, resultado.stdout)
        self.assertNotIn("Traceback", resultado.stderr)

    def test_documento_actual(self):
        resultado = self.ejecutar()
        self.assertEqual(resultado.returncode, 0, resultado.stdout + resultado.stderr)

    def test_numero_de_fuente_duplicado(self):
        self.cambiar(r"^48\. ", "47. Otra fuente. https://example.org/otra\n48. ")
        self.rechaza(self.ejecutar(), "fuentes duplicadas: ['47']")

    def test_duplicado_sin_enlace(self):
        self.cambiar(r"^48\. ", "47. Otra fuente sin enlace.\n48. ")
        self.rechaza(self.ejecutar(), "fuentes duplicadas: ['47']")

    def test_falta_la_tabla(self):
        for seccion in ("3.3", "4.3"):
            with self.subTest(seccion):
                shutil.copy(AQUI / "DISENO.md", self.diseno)
                self.cambiar(rf"(?<=### {re.escape(seccion)} )([^\n]*)\n\n(?:\|[^\n]*\n)+", "Reglas\n\n")
                self.rechaza(self.ejecutar(), f"falta la tabla de ### {seccion}")

    def test_tabla_sin_filas(self):
        self.cambiar(r"(?<=\| Traducción al juego \|\n\|---\|---\|---\|\n)(?:\|[^\n]*\n)+", "")
        self.rechaza(self.ejecutar(), "falta la tabla de ### 4.3")

    def test_falta_la_seccion(self):
        self.cambiar(r"^### 4\.3 [^\n]*\n", "")
        self.rechaza(self.ejecutar(), "falta la tabla de ### 4.3")

    def test_regla_sin_fuente(self):
        self.cambiar(r"(?<=\| Traducción al juego \|\n\|---\|---\|---\|\n)", "| Otro | Regla | Juego |\n")
        self.rechaza(self.ejecutar(), "regla sin fuente: | Otro")

    def test_curl_falla_aunque_diga_200(self):
        self.rechaza(self.ejecutar("--red", curl="printf 200; exit 28"), "enlace 1: 200, curl 28")

    def test_codigo_http_malo(self):
        self.rechaza(self.ejecutar("--red", curl="printf 403"), "enlace 1: 403, curl 0")

    def test_curl_correcto(self):
        resultado = self.ejecutar("--red", curl="printf 200")
        self.assertEqual(resultado.returncode, 0, resultado.stdout + resultado.stderr)


if __name__ == "__main__":
    unittest.main()
