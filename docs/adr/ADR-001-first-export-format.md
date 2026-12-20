# ADR-001 — Primer formato de exportación: DXF

Estado: propuesto (gate R7-G1)
Fecha: 2026-12-02

## Contexto

MODVEX necesita un primer formato de salida de manufactura. El roadmap
(R7) exige una decisión de producto registrada antes de implementar
adaptadores: formato, usuarios objetivo, alcance semántico, convenciones de
coordenadas/orientación, política de sobrescritura, método de validación
por consumidor y evaluación legal/derechos.

## Decisión

**DXF ASCII (versión AC1015 / AutoCAD 2010)** como primer formato de
exportación de manufactura, con unidades milimétricas (`$INSUNITS = 4`).

## Usuarios objetivo

Talleres de patronaje y corte que consumen archivos en plotters, cutters
 láser/CNC o software CAD intermedio (Seamly2D, Optitex, Cadcraft, etc.).

## Alcance semántico v1

- Contorno principal de cada pieza (sólida de costura) como `LWPOLYLINE`
  cerrada en capa `PIECE`.
- Contorno de margen de costura (resultado del motor `seam.rs`) como
  `LWPOLYLINE` cerrada en capa `SEAM`.
- Grainline como `LINE` en capa `GRAIN`.
- Muescas como `POINT` en capa `NOTCH` sobre el contorno de costura.
- Etiqueta de pieza (letra + nombre + cantidad) como `TEXT` en capa
  `LABEL`.
- Unidades: milímetros, eje Y hacia arriba (convención DXF nativa, coincide
  con el plano del modelo — no hay volteo).
- Cuantización de salida: `0.01 mm` (precisión de manufactura declarada en
  la spec §5; se reporta en el manifiesto, no se usa como tolerancia del
  kernel).
- Cantidad: cada copia colocada en el layout se exporta como entidades
  repetidas por capa (sin bloques), determinista.

## Convenciones

- Coordenadas del modelo en mm, Y-up. El layout coloca copias desde el
  origen con márgenes y separación deterministas (port de `layout.ts`).
- Capas fijas: `PIECE`, `SEAM`, `GRAIN`, `NOTCH`, `LABEL`, `BORDER`.
- El archivo se genera siempre desde la escena canónica
  (`manufacturing.rs`), nunca desde el render SVG.

## Política de sobrescritura

La exportación es una función pura documento → bytes; no hay estado de
overwrite en el core. La ruta UI descarga el archivo con nombre
`<documento>-corte.dxf`; la ruta headless escribe la ruta indicada por el
usuario.

## Validación por consumidor

- Test de estructura: el DXF emitido se re-parsea con un lector mínimo del
  propio crate (sección HEADER/TABLES/ENTITIES) y se verifican `$INSUNITS`,
  capas y cierre de polilíneas.
- Test geométrico: las entidades `PIECE` de la primera copia coinciden con
  el contorno de la pieza fuente dentro de la cuantización.
- Consumidor externo: pendiente de validación manual con un lector DXF
  real antes del release (registrado como limitación conocida).

## Evaluación legal/derechos

DXF es un formato público documentado por Autodesk; MODVEX emite solo
geometría propia derivada del documento del usuario. No se incluye código
ni datos de terceros. Sin bloqueo legal identificado.

## Alternativas consideradas

- **SVG**: ya existe para vista/layout, pero no declara unidades de
  manufactura ni capas CAD; queda como salida de vista, no de corte.
- **PDF**: imprenta, no fabricación; pospuesto.
- **HPGL/PLT**: obsoleto para nuevos flujos; descartado.

## Consecuencias

- La escena canónica (`manufacturing.rs`) es independiente del formato:
  futuros adaptadores (PDF técnico, HPGL) consumen la misma escena.
- El layout de corte se porta a Rust para que UI y headless compartan la
  misma colocación determinista.
