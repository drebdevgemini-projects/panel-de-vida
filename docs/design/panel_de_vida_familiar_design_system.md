---
name: "Panel de vida familiar — Warm Paper Editorial"
description: "Editorial light-mode design system on warm white paper with near-monochrome ink, blush-peach focal accents, and quiet serif/sans hierarchy for a mobile-first family PWA."
---

## Overview

**Panel de vida familiar** es una PWA móvil para unas 5 personas de un mismo hogar que reúne horario semanal, finanzas en pesos colombianos y estudio bíblico bajo un sistema editorial sereno y legible. Inspirado en la estética *Warm Paper Editorial* (Steep), combina titulares en serif ligero (`Source Serif 4`, sustituto de Signifier en Google Fonts) sobre lienzo blanco puro con una tipografía sans funcional (`Inter`, sustituto de Söhne en Google Fonts) y un único acento cálido en durazno (`#fbe1d1`) reservado para énfasis puntual. El resultado es una interfaz tranquila, sin ruido visual ni tableros recargados, pensada para consultar y registrar en pocos toques desde el celular.

## Colors

La paleta es intencionalmente acromática en un 97 %: texto y acciones principales en **Ink Black** (`#17191c`) sobre **Paper White** (`#ffffff`), superficies secundarias en **Mist Gray** (`#f2f2f3`) y bandas alternas en **Fog White** (`#fafafb`). El único par cromático es **Blush Peach** (`#fbe1d1`) con tinta **Sienna Brown** (`#5d2a1a`), reservado para tarjetas de énfasis editorial (máximo una por vista) y trazos de gráficas gestuales. Nunca se usa color como única señal: los estados (cumplido, 80 %, 100 %, saltado) se acompañan siempre de etiqueta, ícono o forma.

```yaml
colors:
  ink-black: "#17191c"
  paper-white: "#ffffff"
  mist-gray: "#f2f2f3"
  fog-white: "#fafafb"
  slate-gray: "#777b86"
  ash-gray: "#979799"
  smoke-gray: "#a3a6af"
  blush-peach: "#fbe1d1"
  sienna-brown: "#5d2a1a"
  primary: "#17191c"
  on-primary: "#ffffff"
  secondary: "#f2f2f3"
  on-secondary: "#17191c"
  accent: "#fbe1d1"
  on-accent: "#5d2a1a"
  surface: "#ffffff"
  on-surface: "#17191c"
  surface-variant: "#f2f2f3"
  on-surface-variant: "#5a5e68"
  surface-fog: "#fafafb"
  outline: "#e5e5e7"
```

## Typography

Se utiliza una dupla tipográfica que equilibra calidez editorial y legibilidad móvil:

- **Display y titulares (`Source Serif 4` — sustituto en Google Fonts de `Signifier`):** Reservada exclusivamente para titulares H1/H2, siempre en peso `400` (regular) en todas las escalas. Su firma visual es el serif ligero con tracking negativo (`-0.015em` a `-0.025em`) que transmite calma sin gritar en negrita.
- **Cuerpo, UI y navegación (`Inter` — sustituto en Google Fonts de `Sohne`):** Cubre desde metadatos de `14px` hasta subtítulos de `26px`, usando pesos suaves (`400`, `450`, `500`) para jerarquía fina. En cifras financieras (COP) y horarios se recomienda `tabular-nums`.

```yaml
typography:
  display:
    fontFamily: "Source Serif 4"
    fontSize: 90px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: -2.25px
  display-mobile:
    fontFamily: "Source Serif 4"
    fontSize: 32px
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: -0.64px
  heading-lg:
    fontFamily: "Source Serif 4"
    fontSize: 64px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: -0.96px
  heading-lg-mobile:
    fontFamily: "Source Serif 4"
    fontSize: 30px
    fontWeight: 400
    lineHeight: 1.22
    letterSpacing: -0.45px
  heading:
    fontFamily: "Source Serif 4"
    fontSize: 44px
    fontWeight: 400
    lineHeight: 1.3
    letterSpacing: -0.66px
  heading-mobile:
    fontFamily: "Source Serif 4"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 1.25
    letterSpacing: -0.42px
  heading-sm:
    fontFamily: "Inter"
    fontSize: 26px
    fontWeight: 450
    lineHeight: 1.18
    letterSpacing: -0.23px
  subheading:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 20px
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: 0px
  body:
    fontFamily: "Inter"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.35
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  caption:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 430
    lineHeight: 1.5
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
    letterSpacing: 0px
```

## Layout & Spacing

El sistema usa una unidad base estricta de **4px** con densidad confortable pensada para lectura y toque cómodo en celular (`390px`), escalando a un contenedor centrado de `1200px` máximo en escritorio. En móvil, las vistas usan márgenes laterales de `16px` a `20px`, relleno interno de tarjetas de `20px`, separación entre elementos de `8px`–`12px` y separación entre bloques de `24px`–`32px` (y `80px` entre secciones amplias de escritorio). Las cuadrículas como el mapa de calor semestral se deslizan horizontalmente en celular mostrando primero las semanas recientes.

```yaml
spacing:
  4: 4px
  8: 8px
  12: 12px
  16: 16px
  20: 20px
  24: 24px
  28: 28px
  32: 32px
  40: 40px
  64: 64px
  80: 80px
  96: 96px
  124: 124px
  128: 128px
  160: 160px
```

## Elevation & Depth

La profundidad es casi plana y ligera:

- **Superficie base (`#ffffff`) y tarjetas neutras (`#f2f2f3`) / durazno (`#fbe1d1`):** Sin sombra ni borde grueso; la separación se logra por tono y aire.
- **Artefactos flotantes, modales y menús (`#ffffff`):** Son los únicos elementos con elevación sutil: borde hairline (`1px` al 5 % de opacidad) y sombra difusa al 8 %–10 % (`0 4px 24px rgba(0,0,0,0.08)` para menús/popovers, `0 20px 25px -5px rgba(0,0,0,0.1)` para tarjetas flotantes destacadas).

## Shapes

El lenguaje de formas descansa en dos radios estructurales principales: **`9999px`** (píldora completa) para todos los botones, chips de filtro y avatares, y **`24px`** para tarjetas de contenido principales. Los campos de entrada y tarjetas pequeñas usan `16px`, las tarjetas flotantes `20px` y las miniaturas/imágenes `12px`. Nunca se usan esquinas rectas ni radios menores a `12px` en contenedores.

```yaml
rounded:
  sm: 4px
  DEFAULT: 12px
  md: 16px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

El movimiento es breve y silencioso: las respuestas locales (tocar un botón, marcar una actividad como hecha, cambiar de pestaña) ocurren en `100ms`, mientras que hojas inferiores, modales y cajones entran en `250ms` con desaceleración suave y salen en `150ms`. Nada gira ni rebota de forma decorativa, y se respeta `prefers-reduced-motion` animando únicamente `transform` y `opacity`.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tono de voz:** Cercano, claro y sereno; habla como un organizador familiar confiable sin tecnicismos ni sermones.
- **Capitalización:** Tipo oración (*sentence case*) en títulos, botones, pestañas y etiquetas (*"Marcar como hecha"*, *"Registrar movimiento"*, *"Cerrar mes"*).
- **Terminología fija:** Se usa *actividad* (no "tarea" ni "evento" por separado), *movimiento* (para ingreso, gasto, transferencia o abono), *ahorro* (como cuenta/categoría), *sesión* y *tema* (en Estudio bíblico), y niveles de permiso exactos (*Sin acceso*, *Lector*, *Editor*).
- **Botones de acción:** Verbo en infinitivo o frase breve orientadora (*"Guardar actividad"*, *"Registrar gasto"*, *"Saltar esta semana"*), nunca "Aceptar" o "Enviar".
- **Estados vacíos y errores:** Mensajes directos con siguiente paso concreto (*"Sin actividades para hoy. Agrega una o revisa Pendientes."*, *"Esta categoría no tiene temas guardados. Agrega uno antes del lunes."*).
- **Números y fechas:** Moneda en pesos colombianos con separador de miles por punto y sin decimales innecesarios (`$ 185.000`), porcentajes enteros (`80 %`), y fechas claras en español (`22 dic`, `Lun 22 – Dom 28`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

## Do's and Don'ts

### Do
- Usa `Source Serif 4` en peso `400` para titulares de pantalla y cifras editoriales destacadas; nunca uses negrita (`600+`) en la serif.
- Usa la superficie `#fbe1d1` (*Blush Peach*) como máximo una vez por vista y siempre sobre fondo blanco `#ffffff` o `#f2f2f3`, con texto `#5d2a1a`.
- Mantén `rounded-full` (`9999px`) en todos los botones y `rounded-xl` (`24px`) en las tarjetas de contenido principales.
- Empareja el botón primario relleno (`#17191c`) con su par secundario fantasma (borde `#17191c`, fondo transparente) cuando haya dos acciones en fila.
- Respeta la escala de `4px` en rellenos y brechas (`8px`, `12px`, `16px`, `20px`, `24px`).

### Don't
- No introduzcas colores cromáticos fuera del par durazno/siena (`#fbe1d1` / `#5d2a1a`); el sistema es 97 % acromático.
- No apliques sombras a tarjetas de contenido neutras o durazno; solo los artefactos flotantes, modales o menús llevan elevación.
- No uses `#5d2a1a` (*Sienna Brown*) como texto sobre fondo blanco; úsalo únicamente sobre `#fbe1d1` o en trazos de gráficas.
- No subrayes enlaces de texto en reposo; usa la flecha `→` al final de la etiqueta y subraya solo al pasar el cursor.
