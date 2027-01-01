"""Reglas puras para los agregados nacionales de zonas.

No lee archivos, no usa red y no depende de osmium. Solo clasifica etiquetas
exactas de las cinco categorías encargadas, cuenta la estructura del elemento y
detecta superposiciones explícitas en el mismo objeto. Descartar cualquier otro
campo impide publicar nombres, contactos, identificadores o ubicaciones.

El `type` de una relación es texto libre en OSM: aquí se reduce a una lista
fija y todo lo demás se cuenta como `otro`, para que nunca salga como clave.
"""
import json
import sys
from collections import Counter

CATEGORIAS = (
    ('parque', 'leisure', 'park'),
    ('zona_juegos', 'leisure', 'playground'),
    ('reserva_natural', 'leisure', 'nature_reserve'),
    ('parque_nacional', 'boundary', 'national_park'),
    ('jardin_botanico', 'garden:type', 'botanical'),
)
CLAVES = tuple(dict.fromkeys(clave for _, clave, _ in CATEGORIAS))
GEOMETRIAS = ('nodo', 'via_abierta', 'via_cerrada', 'relacion')
TIPOS_RELACION_FIJOS = ('multipolygon', 'boundary', 'site')
TIPOS_RELACION = TIPOS_RELACION_FIJOS + ('otro', 'sin_tipo')


def categorias(etiquetas):
    """Devuelve las categorías que coinciden exactamente, ordenadas por nombre."""
    if not hasattr(etiquetas, 'get'):
        etiquetas = dict(etiquetas)
    return tuple(sorted(nombre for nombre, clave, valor in CATEGORIAS
                        if etiquetas.get(clave) == valor))


def via_cerrada(refs):
    """Una vía es cerrada si tiene al menos cuatro nodos y vuelve al primero.

    Es la única definición de cierre: la usan el lector del PBF y las pruebas.
    """
    return len(refs) >= 4 and refs[0] == refs[-1]


def tipo_relacion_fijo(valor):
    """Reduce el `type` libre de una relación a la lista fija, sin distinción de espacios."""
    valor = (valor or '').strip()
    if not valor:
        return 'sin_tipo'
    if valor in TIPOS_RELACION_FIJOS:
        return valor
    return 'otro'


def clasificar_geometria(tipo, cerrada=False):
    """Clasifica solo por estructura del elemento, sin resolver anillos ni áreas."""
    if tipo == 'node':
        return 'nodo'
    if tipo == 'way':
        return 'via_cerrada' if cerrada else 'via_abierta'
    if tipo == 'relation':
        return 'relacion'
    raise ValueError(f'Tipo de elemento desconocido: {tipo}')


class Agregado:
    """Contadores exclusivamente agregados. No guarda elementos ni etiquetas."""

    def __init__(self):
        self.categorias = {
            nombre: {
                'etiqueta': f'{clave}={valor}',
                'total': 0,
                'geometria': {g: 0 for g in GEOMETRIAS},
                'relaciones_por_tipo': {t: 0 for t in TIPOS_RELACION},
            }
            for nombre, clave, valor in CATEGORIAS
        }
        self.combinaciones = Counter()

    def anotar(self, tipo, etiquetas, cerrada=False, tipo_relacion=None):
        """Suma un elemento si coincide con alguna categoría. Devuelve si sumó."""
        nombres = categorias(etiquetas)
        if not nombres:
            return False
        geometria = clasificar_geometria(tipo, cerrada)
        for nombre in nombres:
            fila = self.categorias[nombre]
            fila['total'] += 1
            fila['geometria'][geometria] += 1
            if geometria == 'relacion':
                fila['relaciones_por_tipo'][tipo_relacion_fijo(tipo_relacion)] += 1
        self.combinaciones[nombres] += 1
        return True

    def resultado(self):
        categorias_salida = {}
        suma = 0
        for nombre, _, _ in CATEGORIAS:
            fila = self.categorias[nombre]
            categorias_salida[nombre] = {
                'etiqueta': fila['etiqueta'],
                'total': fila['total'],
                'geometria': {g: fila['geometria'][g] for g in GEOMETRIAS},
                'relaciones_por_tipo': dict(fila['relaciones_por_tipo']),
            }
            suma += fila['total']
        todas = [
            {'categorias': list(clave), 'elementos': n}
            for clave, n in sorted(self.combinaciones.items(), key=lambda par: (-par[1], par[0]))
        ]
        combinaciones = [item for item in todas if len(item['categorias']) > 1]
        superpuestos = sum(item['elementos'] for item in combinaciones)
        repetidos = sum((len(item['categorias']) - 1) * item['elementos'] for item in todas)
        return {
            'categorias': categorias_salida,
            'elementos_unicos': suma - repetidos,
            'superposicion_explicita': {
                'elementos': superpuestos,
                'combinaciones': combinaciones,
            },
        }


def lote(casos):
    """Procesa una lista JSON de elementos sintéticos para pruebas sin PBF.

    Una vía trae `refs`, la lista de identificadores de sus nodos, y el cierre
    se deduce con la misma función que usa el lector del PBF.
    """
    agregado = Agregado()
    for caso in casos:
        agregado.anotar(
            caso.get('tipo', 'node'),
            caso.get('etiquetas', {}),
            cerrada=via_cerrada(caso.get('refs', [])),
            tipo_relacion=caso.get('tipo_relacion'),
        )
    return agregado.resultado()


if __name__ == '__main__':
    json.dump(lote(json.load(sys.stdin)), sys.stdout, ensure_ascii=False, separators=(',', ':'))
    sys.stdout.write('\n')
