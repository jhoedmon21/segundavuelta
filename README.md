# segundavuelta

Tablero interactivo de la **segunda vuelta regional de Arequipa 2026** (ONPE), con resultados por provincia y por distrito.

- Mapa de provincias en 2D y 3D (Three.js) coloreado por % de Zegarra, ventaja o votos.
- Filtrado cruzado: provincia, ranking, ficha, KPIs y tabla de distritos responden entre sí.
- 109 distritos con búsqueda, filtros, orden y exportación CSV.
- Una sola hoja en escritorio, sin scroll de página; se apila en tableta y móvil.
- Paleta: rojo de Fuerza Arequipeña (`#E61919`) para Zegarra y azul acero para Huisa; ambos partidos declaran rojo y blanco, así que el azul mantiene legible el duelo.
- Tipografía: Newsreader (SIL OFL) para titulares y cifras de resultado; Inter para interfaz y datos. Las dos se incrustan en el HTML, sin fuentes externas.

## Datos

ONPE al 7 de diciembre de 2026, vía Pancarta:

- Corte provincial: 05:12 h, 99,17 % de actas (4 159 de 4 194).
- Corte distrital: 09:22 h, 99,88 % de actas (4 189 de 4 194).

Son recuentos intermedios, no proyecciones ni resultados oficiales proclamados. El detalle metodológico está dentro del tablero, en «Metodología».

## Desarrollo

```bash
npm install
node build.js          # ensambla src/ y compila Tailwind en index.html
node serve.js 5173     # http://localhost:5173/index.html
```

`index.html` es un archivo autocontenido (CSS y fuente Inter embebidos) que carga `three.module.min.js` desde el mismo directorio.

### Estructura

- `src/head.html`, `src/body.html`, `src/app.js`, `src/data.js`: fuentes del tablero.
- `tailwind.input.css`: sistema visual; se compila dentro de `index.html`.
- `font.css`: fuentes Inter y Newsreader embebidas (Newsreader en un subconjunto para titulares).
- `build.js`: ensambla las fuentes y compila/incrusta el CSS.
- `three.module.min.js`: copia local de Three.js 0.169.

## Despliegue

Sitio estático ya compilado: se publica la raíz del repositorio (`index.html` + `three.module.min.js`), sin comando de build.

Producción: https://segundavuelta-alpha.vercel.app
