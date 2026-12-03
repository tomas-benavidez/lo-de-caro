# UI/UX Minimalista, SelectorBuscable y Modo Oscuro — Lo de Caro

- **Rama**: `feat/ui-ux-minimal-dark` (desde `main` `a0227d6`)
- **Estado**: Completado localmente y verificado (`ui-verifier` APPROVED)
- **Alcance diferido**: Nueva funcionalidad clave (siguiente plan tras aprobar UI/UX).

## Specs

- **S1**: "viendo el desktop y el responsive. siento que hay muchas cosas que le faltan contraste o sombras, es raro como se ve todo muy plano, no se distingue una cosa de otra" (Sistema real de superficies y elevación en Modo Claro y Modo Oscuro cálido `darkMode: 'class'`, velo reforzado sobre fondos, cards opacas con bordes nítidos, inputs definidos y texto secundario mínimo AA).
- **S2**: "aparte para el responsive algo que hay que modificar de manera urgente es el tema de los desplegables sobre todo en recetas, cuando queres agregar una receta y pones algun insumo ese desplegable con todos los insumos se romepe y no se ve nada." (Componente reutilizable `<SelectorBuscable>` con dropdown buscable en desktop y bottom-sheet táctil en mobile para los 5 selectores dinámicos, más `min-w-0` en los 6 `<select>` estáticos).
- **S3**: "aparte hay muchos botones o texto distribuido en las paginas que algunos me parecen inncesesarios... siento que puede ser mucho mas minimalista sin tantas cosas e info e igual se va a entender y ser mas intuitiva." + "prefiero renombrarla a \"gastos en insumos\" o \"dinero en insumos\" algo asi, mas claro no tan tecnico y con todos los nombres lo mismo. hay muchos terminos que estan demasiado tecnicos cuando no creo que haga falta" (Poda minimalista cumpliendo `docs/manual_marca.md`: cero cards-sobre-cards, cero pills `"STOCK OK"`, cero bloques decorativos, y lenguaje claro y cotidiano en las 6 pantallas y 12 modales).
- **S4**: "aparte de eso me gustaria ver de hacer un modo oscuro. para la app capaz ahi se soluciona mucho el tema del contraste de las cosas" (Modo Oscuro cálido de obrador con `useTema`, persistencia en `localStorage`, script sin parpadeo FOUC en `index.html`, logo `png beige.svg` en oscuro y toggle en login y header).

## Tasks

- [x] **T1 (Wave 1)** — Fundaciones de tema (`darkMode: 'class'`, `useTema` con `ProveedorTema`, `index.html` sin FOUC, `index.css`), `<SelectorBuscable>` responsive y contraste/modo oscuro en `Boton`, `BannerActualizacionPwa`, `PantallaLogin` y `App` | Specs: `S1, S2, S4` | Ruta: `delegated (ui-core)` | Commit: `bda9e06`
- [x] **T2 (Wave 2A)** — `<SelectorBuscable>` en los 5 selectores dinámicos, `min-w-0` en `<select>` estáticos, limpieza visual, lenguaje claro y Modo Oscuro en los 12 modales (`Modal*.tsx`) | Specs: `S1, S2, S3, S4` | Ruta: `delegated (ui-modales)` | Commit: `28dbd13`
- [x] **T3 (Wave 2B)** — Contraste real, Modo Oscuro cálido, poda minimalista y lenguaje cotidiano en `PanelPrincipal.tsx`, 5 `Lista*.tsx` y `TableroFinanzas.tsx` | Specs: `S1, S3, S4` | Ruta: `delegated (ui-pantallas)` | Commit: `c07ad4b`
- [x] **T4 (Wave 3A)** — Tests unitarios/UI de `SelectorBuscable`, `useTema` y actualización de regresiones en `tests/presentation/*` | Specs: `S1, S2, S3, S4` | Ruta: `delegated (ui-qa)` | Commit: `b9c14a4`
- [x] **T5 (Wave 3B & Cierre)** — Auditoría independiente (`ui-verifier`), corrección quirúrgica de 5 estados (`ui-fixer`, `9a84bd4`) y cierre de logbook | Specs: `S1, S2, S3, S4` | Ruta: `delegated (ui-fixer, ui-verifier)` | Commit: `9a84bd4`

## Log

- **L1**: Usuario (2026-12-02): Solicita corregir contraste/planitud en desktop y responsive, arreglar de urgencia los desplegables rotos (especialmente insumos en recetas), implementar modo oscuro cálido, podar ruido/botones/textos innecesarios y reemplazar términos demasiado técnicos (ej. "Valor Valorizado" -> "Dinero en insumos") por lenguaje claro antes de pasar al siguiente plan funcional.
- **L2**: Cierre local verificado (2026-12-02): Commits en `feat/ui-ux-minimal-dark`: `bda9e06` (T1 `ui-core`: `useTema`, `SelectorBuscable`, `darkMode: 'class'`), `c07ad4b` (T3 `ui-pantallas`: poda minimalista, contraste, modo oscuro y lenguaje claro), `28dbd13` (T2 `ui-modales`: `SelectorBuscable` en los 5 selects dinámicos + `min-w-0` + simplificación/modo oscuro en 12 modales), `b9c14a4` (T4 `ui-qa`: tests `SelectorBuscable` y `useTema`), `9a84bd4` (T5 `ui-fixer`: 5 estados UI en 14 botones de `Lista*.tsx`). `ui-verifier` aprobó (`21/21` archivos, `206/206` tests, `tsc --noEmit` 0 errores, `vite build` OK).
