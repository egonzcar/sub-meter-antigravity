<p align="center">
  <img src="../../assets/logo.svg" alt="Sub Meter" width="112" />
</p>
<p align="center">
  <strong>Medidor de uso de suscripción para Google Antigravity y OpenAI Codex CLI.</strong>
</p>
<p align="center">
  <a href="../../LICENSE"><img src="https://img.shields.io/github/license/egonzcar/sub-meter-antigravity?style=flat" alt="Licencia MIT"></a>
  <a href="https://github.com/egonzcar/sub-meter-antigravity/actions/workflows/ci.yml"><img src="https://github.com/egonzcar/sub-meter-antigravity/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-339933?style=flat&logo=node.js&logoColor=white" alt="Node >= 20">
  <img src="https://img.shields.io/badge/dependencias-0-blue?style=flat" alt="Sin dependencias">
</p>

<p align="center">
  <a href="../../README.md" title="English" aria-label="English">🇬🇧</a> ·
  <strong title="Español" aria-label="Español">🇪🇸</strong>
</p>

---

Consulta el uso, el ritmo y los reinicios con `/sub-meter` en Antigravity o
`$sub-meter:sub-meter` en Codex. Ambos plugins ofrecen la herramienta MCP
`quota` de solo lectura. Antigravity CLI también admite una barra persistente:

```text
plan · Gemini Helium · ctx 14%              5h ━━━━━━──── 58% ↻ 2h 10m  |  week ━━━─┃───── 33% ↻ 6d 23h
```

En planes con solo cuota semanal (Free / Plus / Starter), muestra automáticamente la ventana disponible:

```text
Gemini Helium · ctx 14%                                                     week ━━━─┃───── 33% ↻ 6d 23h
```

## Características de Antigravity

- **Siempre activo entre sesiones:** Se registra en `~/.gemini/antigravity-cli/settings.json` para que, aunque cierres y vuelvas a abrir `agy`, Sub Meter arranque automáticamente sin invocarlo.
- **Inicio instantáneo:** Guarda en caché la última lectura local (por correo de cuenta) para mostrar la barra desde el primer momento al abrir la sesión.
- **Ventanas de 5 horas y semanal:** Muestra ambas a la vez (`both`, por defecto), rotando (`rotate`) o fija (`session` / `week`). Soporta planes con un solo bucket y múltiples familias de modelos (`gemini-*`, `claude-*`, etc.).
- **Marca de ritmo (`┃`):** Indica qué fracción de la ventana ha transcurrido. Si el consumo pasa la marca (`━┃━━━`), gastas más rápido que el tiempo; si queda antes (`━━─┃─`), vas con margen.
- **Alertas por umbral (`hooks.json`):** Avisos en línea sin consumir tokens del modelo (`metadata.user_markdown`), una sola vez por umbral y ventana de reinicio:
  - **Alerta del 90% activada por defecto** (`warnAt90: true`)
  - **Alerta del 75% opcional / desactivada por defecto** (`warnAt75: false`)
- **Diseño responsivo:** Se adapta a `terminal_width` — oculta primero la barra, luego el contador de reinicio y por último el medidor antes de romper la línea del footer.
- **Colores por uso:** Verde `< 75%`, amarillo `75–89%`, rojo `>= 90%` (respeta `NO_COLOR`).
- **Cero dependencias:** Node.js ESM puro (`>= 20`), compatible con Windows, macOS y Linux.
- **Skill `/sub-meter`:** Disponible en Antigravity CLI, App e IDE para consultar la cuota en vivo con `agy usage --json` o cambiar la configuración.

## Instalación

Requisitos: Node.js `>= 20` y el CLI correspondiente en `PATH`. No hace
falta ejecutar `npm install`. Usa una copia limpia del repositorio: Codex
copia el directorio del plugin a su caché.

```bash
git clone https://github.com/egonzcar/sub-meter-antigravity.git
cd sub-meter-antigravity
```

### OpenAI Codex CLI

Usa una versión de Codex con `plugin add` y `app-server` (probado con 0.180.0).
Inicia sesión con `codex login` y una cuenta de ChatGPT que indique límites de uso.

```bash
codex plugin marketplace add .
codex plugin add sub-meter@sub-meter-tools
codex mcp list
```

Abre una sesión nueva de `codex` e invoca `$sub-meter:sub-meter` o pide
«Muéstrame mi cuota de Codex con Sub Meter». El plugin registra su servidor
local por stdio. No requiere modificar `config.toml` ni `AGENTS.md`, ni
configurar claves o `bearer_token_env_var`. Conserva el repositorio para
actualizar el catálogo local.

```bash
node scripts/usage.mjs --host codex --no-color
node scripts/usage.mjs --host codex --json
node scripts/setup.mjs --host codex set metric remaining
node scripts/setup.mjs --host codex get
```

Codex consulta `account/rateLimits/read` mediante `codex app-server`, sin
leer historiales ni recurrir a Antigravity. Las cuentas con clave de API
pueden no mostrar cuotas. Si falla, comprueba `codex login status` y `/status`.
Codex permite configurar su barra nativa con `/statusline`, pero no admite
la barra personalizada de `agy` ni sus alertas `PreInvocation`. Las barras de
Sub Meter en Codex se muestran bajo demanda.

Para desinstalar:

```bash
codex plugin remove sub-meter@sub-meter-tools
codex plugin marketplace remove sub-meter-tools
```

### Google Antigravity CLI / App

```bash
# 1. Instalar la skill, el servidor MCP local y el hook de alertas
agy plugin install .

# 2. Opcional, solo CLI: activar la barra persistente (crea una copia de settings.json)
npm run setup
```

Después abre una nueva sesión de `agy` — Sub Meter arrancará automáticamente cada vez sin tener que invocarlo.

La App y el IDE pueden usar `/sub-meter` sin la barra del CLI. La consulta
requiere `agy` en `PATH` con sesión iniciada. Para desinstalar:

```bash
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs uninstall
agy plugin uninstall sub-meter
```

## Configuración

Antigravity usa `~/.gemini/config/sub-meter.json`. Codex usa
`$CODEX_HOME/sub-meter.json` (por defecto `~/.codex/sub-meter.json`) y admite
`cells`, `showTimeMark`, `metric` y `color` para los informes. MCP siempre
devuelve texto sin color y JSON estructurado. `SUB_METER_CONFIG` cambia la
ruta; las variables de entorno tienen prioridad sobre el archivo.
Reinicia el cliente tras cambiar su entorno.

```bash
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set display rotate
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set warnAt75 true
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs set warnAt90 false
node ~/.gemini/config/plugins/sub-meter/scripts/setup.mjs get
```

| Clave | Variable env | Por defecto | Valores |
| :--- | :--- | :--- | :--- |
| `display` | `SUB_METER_DISPLAY` | `"both"` | `"both"`, `"rotate"`, `"session"`, `"week"` |
| `rotateSeconds` | `SUB_METER_ROTATE_SECONDS` | `8` | `1`–`3600` |
| `showTimeMark` | `SUB_METER_SHOW_TIME_MARK` | `true` | `true`, `false` |
| `metric` | `SUB_METER_METRIC` | `"used"` | `"used"`, `"remaining"` |
| `cells` | `SUB_METER_CELLS` | `10` | `4`–`30` |
| `stackWithDefault` | `SUB_METER_STACK_WITH_DEFAULT` | `false` | `true`, `false` |
| `color` | `SUB_METER_COLOR` | `"auto"` | `"auto"`, `"always"`, `"never"` |
| `group` | `SUB_METER_GROUP` | `"auto"` | `"auto"`, `"all"`, o familia (p. ej. `"gemini"`) |
| `warnAt90` | `SUB_METER_WARN_AT_90` | `true` | `true`, `false` |
| `warnAt75` | `SUB_METER_WARN_AT_75` | `false` | `true`, `false` |

> Cambiar `stackWithDefault` mediante `setup.mjs set` también sincroniza `stack_with_default` en `~/.gemini/antigravity-cli/settings.json`.

## Consulta de cuota en vivo

Usa `--host agy` (por defecto) o `--host codex` desde el repositorio:

```bash
npm run usage
# o texto plano / JSON:
node scripts/usage.mjs --no-color
node scripts/usage.mjs --json
node scripts/usage.mjs --host agy --normalized
node scripts/usage.mjs --host codex --normalized
```

`--normalized` devuelve JSON con `{host, groups}` para ambos clientes.
`--json` conserva la respuesta original de `agy`; en Codex solo devuelve
las cuotas normalizadas. Los informes van a stdout (código `0`) y los errores
a stderr (código `1`). La barra y el hook de Antigravity no bloquean la sesión.

## Diferencias frente a Sub Meter de Claude Code

| Aspecto | Claude Code (`midudev/better-claude`) | Antigravity (`sub-meter-antigravity`) |
| :--- | :--- | :--- |
| Integración en el footer | Hook JSX `ui.render` (`register.tsx`) | Comando nativo `statusLine` (`stdin` JSON → `stdout` ANSI) |
| Timer en reposo | `$.clock.every(8000)` | Se ejecuta al cambiar el estado del CLI (máx. cada 300ms); sin timer en reposo, por eso `both` es el valor por defecto |
| Dato de cuota | `percentUsed` | `remaining_fraction` (convertido a `% usado` por defecto; cambiable con `metric: "remaining"`) |
| Buckets por plan | `5h` y `weekly` | Soporta planes solo `weekly`, `5h` + `weekly` y varias familias de modelos |
| Alertas | Solo color en la barra | Color en la barra **+** avisos `PreInvocation` sin tokens (90% activo, 75% opcional) |
| App de escritorio | Desactivado (Desktop ya muestra el uso) | `statusLine` es solo CLI (la App ya muestra el uso); la skill `/sub-meter` funciona en todas partes |

## Desarrollo

```bash
npm test
npm run validate
npm run status
```

Consulta [CHANGELOG.md](../../CHANGELOG.md), [CONTRIBUTING.md](../../CONTRIBUTING.md) y [SECURITY.md](../../SECURITY.md) para más detalles.

## Créditos y licencia

MIT © 2026 Ernesto Gonzalez.

Inspirado y adaptado de **[Sub Meter](https://github.com/midudev/better-claude/tree/main/plugins/sub-meter)** © 2026 Miguel Ángel Durán (`midudev`).
