import fs from "node:fs"
import path from "node:path"
import type { Plugin } from "vite"

/**
 * Empaqueta los motores legacy de `frontend/js/**` dentro del bundle de islas.
 *
 * Los scripts clásicos comparten un único ámbito (como los `<script>` clásicos
 * originales) pero reciben un `window` adaptador interno en vez del window real.
 * El motor v25 se inicializa de forma diferida, igual que antes, cuando se abre
 * el armario (su código superior depende de que el DOM del modal ya exista).
 */
const VIRTUAL_ID = "virtual:mapolt-legacy"
const RESOLVED_ID = "\0" + VIRTUAL_ID

const MAIN_FILES = [
  "frontend/js/pwa.js",
  "frontend/js/app.js",
  "frontend/js/ftth-iconos.js",
  "frontend/js/ftth-flags.js",
  "frontend/js/trazabilidad/ftth-luz-global.js",
  "frontend/js/mapa/ftth-categorias.js",
  "frontend/js/mapa/ftth-capas.js",
  "frontend/js/mapa/ftth-pulsos.js",
  "frontend/js/mapa/ftth-otdr.js",
  "frontend/js/mapa/ftth-trazado.js",
  "frontend/js/mapa/ftth-seleccion-elemento.js",
  "frontend/js/mapa/ftth-tiles.js",
  "frontend/js/mapa/ftth-clusters.js",
  "frontend/js/mapa/ftth-colocacion.js",
  "frontend/js/mapa/ftth-mapa.js",
  "frontend/js/ftth-pop-papel.js",
  "frontend/js/diagrama/ftth-fibra-geometria.js",
  "frontend/js/diagrama/ftth-fusiones.js",
  "frontend/js/diagrama/ftth-diagrama.js",
  "frontend/js/pop/v25-nativo.js",
  "frontend/js/pop/entrada.js",
]

const ENGINE_FILE = "frontend/js/pop/v25-nativo-engine.js"

function preprocess(rel: string, source: string): string {
  let text = source.replace(/\r\n/g, "\n")
  if (rel === "frontend/js/diagrama/ftth-diagrama.js") {
    // El registro de plantillas se inyecta como alias léxico en el wrapper.
    text = text.replace(/^import\s+\{[^}]*\}\s+from\s+["'][^"']*["'];?\s*\n/, "")
  }
  if (rel === "frontend/js/pop/v25-nativo.js") {
    text = text.replace(/^export\s+/gm, "")
  }
  if (rel === "frontend/js/pop/entrada.js") {
    text = text
      .replace(/^import\s+\{[^}]*\}\s+from\s+["'][^"']*["'];?\s*\n/m, "")
      .replace(/^export\s+/gm, "")
  }
  if (rel === ENGINE_FILE) {
    // El motor congelado declara `const` y luego reasigna en la restauración de
    // estado. En script clásico es válido hasta ejecutar esa rama; el bundler
    // lo rechaza estáticamente, así que se relaja a `let` solo en el bundle.
    text = text
      .replace("const originTx={};", "let originTx={};")
      .replace("const traces=[];let traceSeq=0;", "let traces=[];let traceSeq=0;")
  }
  return text
}

interface TopLevelBindings {
  mutable: string[]
  readonly: string[]
}

function collectTopLevelBindings(source: string): TopLevelBindings {
  const mutable = new Set<string>()
  const readonly = new Set<string>()
  const add = (name: string | undefined, target: Set<string>) => {
    if (name && name !== "window") target.add(name)
  }
  for (const match of source.matchAll(/^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm)) {
    add(match[1], mutable)
  }
  for (const match of source.matchAll(/^(?:let|var)\s+([A-Za-z_$][\w$]*)\b/gm)) {
    add(match[1], mutable)
  }
  for (const match of source.matchAll(/^const\s+([A-Za-z_$][\w$]*)\b/gm)) {
    add(match[1], readonly)
  }
  for (const name of mutable) readonly.delete(name)
  return { mutable: Array.from(mutable), readonly: Array.from(readonly) }
}

function exposureCode(bindings: TopLevelBindings): string {
  const lines: string[] = []
  for (const name of bindings.mutable) {
    lines.push(
      `    Object.defineProperty(window, ${JSON.stringify(name)}, { configurable: true, enumerable: true, get() { return ${name}; }, set(v) { ${name} = v; } });`
    )
  }
  for (const name of bindings.readonly) {
    lines.push(
      `    if (!(${JSON.stringify(name)} in window)) Object.defineProperty(window, ${JSON.stringify(name)}, { configurable: true, enumerable: true, get() { return ${name}; } });`
    )
  }
  return lines.join("\n")
}

function readFile(repoRoot: string, rel: string): string {
  const source = fs.readFileSync(path.join(repoRoot, rel), "utf8")
  return preprocess(rel, source)
}

export function legacyBundlePlugin(repoRoot: string): Plugin {
  return {
    name: "mapolt-legacy-bundle",
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID
      return null
    },
    load(id) {
      if (id !== RESOLVED_ID) return null

      const mainSources = MAIN_FILES.map((rel) => ({
        rel,
        code: readFile(repoRoot, rel),
      }))
      const engineSource = readFile(repoRoot, ENGINE_FILE)

      const mergeBindings = (sources: string[]): TopLevelBindings => {
        const mutable = new Set<string>()
        const readonly = new Set<string>()
        for (const src of sources) {
          const b = collectTopLevelBindings(src)
          b.mutable.forEach((n) => {
            if (n !== "__mapoltInitV25Engine") {
              mutable.add(n)
              readonly.delete(n)
            }
          })
          b.readonly.forEach((n) => {
            if (!mutable.has(n)) readonly.add(n)
          })
        }
        return { mutable: Array.from(mutable), readonly: Array.from(readonly) }
      }
      const mainBindings = mergeBindings(mainSources.map((entry) => entry.code))
      const engineBindings = mergeBindings([engineSource])
      engineBindings.mutable = engineBindings.mutable.filter(
        (name) => name !== "__mapoltV25EngineInstalled"
      )

      const body = mainSources
        .map(
          (entry) =>
            `\n// ── ${entry.rel} ─────────────────────────────────────────────\n${entry.code}\n`
        )
        .join("\n")

      return `
import { FTTHPlantillas as __plantillasCatalogo } from "/src/lib/catalogo/plantillas";

export function installLegacy(window) {
  const plantillasDiagrama = __plantillasCatalogo;
  // Contratos que los motores leen como identificador libre y que los
  // adaptadores TS publican en el facade después de instalar los scripts.
  let FTTHTipos;
  let FTTHCarpetas;
  Object.defineProperty(window, "__mapoltSyncGlobals", {
    configurable: true,
    value() {
      FTTHTipos = window.FTTHTipos;
      FTTHCarpetas = window.FTTHCarpetas;
    },
  });

${body}
  window.__mapoltSyncGlobals();

  let __mapoltV25EngineInstalled = false;
  function __mapoltInitV25Engine() {
    if (__mapoltV25EngineInstalled) return;
    __mapoltV25EngineInstalled = true;
${engineSource}
${exposureCode(engineBindings)}
  }

${exposureCode(mainBindings)}
}
`
    },
  }
}
