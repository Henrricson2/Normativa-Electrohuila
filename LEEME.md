# Portal de Normativa Técnica — Electrohuila S.A. E.S.P.

Sitio web estático para consultar y buscar las **Normas Técnicas para Construcción de Electrohuila**
(fuente: `NORMA EH- COMPLETA (2).pdf`, 1.269 páginas).

## Cómo abrirlo

Abra `index.html` con doble clic (Edge, Chrome o Firefox). No necesita servidor, base de datos ni internet.
Si prefiere publicarlo en la intranet, copie la carpeta completa a cualquier servidor web (IIS, Apache, Nginx).

## Funciones

- Buscador por código, nombre, sección y texto completo de las páginas. Ignora tildes y mayúsculas;
  los códigos se comparan sin guiones ni ceros a la izquierda (`trm 15` = `EH-TRM-015`).
- Filtros combinables con conteo: capítulo, nivel de tensión, tipo de documento, sección,
  índice de contenido, tema (puesta a tierra), agrupación en índice y fecha de aprobación.
- Ficha de cada norma con código, nombre, rótulo, aprobación, hojas y visor del PDF original.
- Vista "Explorar estructura" por capítulo → nivel de tensión → sección.
- Enlaces compartibles (la búsqueda y los filtros quedan en la URL), tema claro/oscuro, diseño adaptable a móvil.
- Atajo de teclado: `/` enfoca el buscador.

## Estructura

```
index.html              Página única de la aplicación
assets/css/styles.css   Estilos (tokens de color y tipografía al inicio)
assets/js/search.js     Motor de búsqueda (normalización, ranking, resaltado)
assets/js/app.js        Interfaz: rutas, filtros, resultados, ficha, explorador
data/normas.js          Catálogo de 568 registros (generado)
data/textos.js          Texto completo por norma para la búsqueda en contenido (generado)
docs/<id>.pdf           Páginas originales de cada norma, extraídas sin modificar del PDF fuente
data/miniaturas.js      Miniaturas de la primera hoja (imágenes embebidas)
tools/                  Scripts Python que generaron los datos a partir del PDF
```

## Fidelidad de la información

Códigos, nombres, títulos y descripciones se muestran tal como aparecen en el documento:

- **Código y nombre**: de la tabla *Ítem / Código / Descripción Estructura* del índice de contenido (`…-000`)
  cuando la norma figura allí; si no, del rótulo de la norma.
- **Código/Título en el rótulo**: del cuadro de rótulo de cada hoja. Si difiere del índice, la ficha muestra ambos.
- Cada PDF de `docs/` contiene las páginas originales copiadas byte a byte del PDF fuente (sin reprocesar el contenido).
- 4 ítems aparecen en los índices pero el documento no incluye su plano; se muestran como
  "Ítem listado en índice (sin plano incluido)".

## Actualizar con una nueva versión del PDF

Los scripts de `tools/` reproducen el proceso (requieren Python 3, `pdfplumber`, `poppler-utils` y `qpdf`):
extracción de rótulos (`tblock.py`), índices de contenido (`contents.py`, `parse_contents.py`),
agrupación y correcciones verificadas visualmente (`final.py`, `docs.py`, `match.py`),
exportación (`export.py`, `make_data.py`) y generación de PDFs y miniaturas (`gen_assets.py`).
Tras regenerar, reemplace `data/`, `docs/` y `thumbs/`.
