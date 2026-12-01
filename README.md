# Mistura Fish – Panel de ventas, inventario y reportes

Sistema web para **Mistura Fish Cevichería (Ilo)** construido a partir del SRS 1, SRS 2, CU 1, CU 2 y SDD 1.
Lee las ventas de **Loyverse POS**, muestra el dashboard y los reportes, y agrega lo que Loyverse no tiene:
proveedores, compras, recepción, inventario con costo promedio, mermas, escandallos, rentabilidad,
cuentas por pagar, reservaciones y «Deshacer».

- **Frontend:** HTML + CSS + JavaScript sin compilación (`public/`). Gráficos con Chart.js, exportación con SheetJS y jsPDF (desde CDN).
- **Backend:** funciones serverless de Vercel en Node.js (`api/`).
- **Base de datos:** PostgreSQL en Neon. Todo el estado se guarda como **un documento JSONB versionado** (tabla `estado_app`), tal como define el SDD 1.
- **Sin token de Loyverse funciona en modo demo** con ~60 días de ventas de ejemplo.

---

## 1. Probar en tu computadora (2 minutos)

Requisitos: Node.js 18 o superior.

```bash
npm install
npm run dev
```

Abre <http://localhost:3000> e ingresa con:

| Rol | Contraseña local por defecto |
|---|---|
| Dueña | `duena123` |
| Administrador | `admin123` |

Esas contraseñas solo existen en local cuando no configuras ninguna. En Vercel **no** funcionan: allí debes definir las tuyas.

Sin `DATABASE_URL`, los datos se guardan en `.data/estado.json` (bórralo para empezar de cero).

En el Dashboard aparece **«Cargar datos de ejemplo»**: crea 3 proveedores, 10 insumos, 5 escandallos y 3 compras recibidas para que puedas probar todos los módulos.

Pruebas automáticas (18 pruebas: reglas de negocio de los CU y el almacén SQL sobre PostgreSQL embebido):

```bash
npm test
```

---

## 2. Subir a GitHub y desplegar en Vercel + Neon

1. **GitHub:** crea un repositorio y sube esta carpeta (el `.gitignore` ya excluye `node_modules`, `.env` y `.data`).
   ```bash
   git init && git add . && git commit -m "Mistura Fish v1"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/mistura-fish.git
   git push -u origin main
   ```
2. **Neon:** en <https://neon.tech> crea un proyecto y copia la *connection string* (`postgresql://…?sslmode=require`). No tienes que crear tablas: la app crea `estado_app` en el primer uso.
3. **Vercel:** en <https://vercel.com> → *Add New → Project* → importa el repositorio.
   - *Framework Preset:* **Other**. No cambies *Build Command* ni *Output Directory* (Vercel sirve `public/` y convierte `api/*.js` en funciones).
   - En *Environment Variables* agrega las del punto 3.
   - Pulsa **Deploy**.
   - Alternativa: en Vercel → *Storage* → *Neon* crea la base desde Vercel y te agrega `DATABASE_URL` automáticamente.
4. Abre la URL que te da Vercel e ingresa con tu contraseña.

Cada `git push` a `main` vuelve a desplegar.

---

## 3. Variables de entorno

| Variable | Obligatoria | Para qué |
|---|---|---|
| `DATABASE_URL` | Sí en Vercel | Conexión a Neon. Sin ella, en Vercel no se guardaría nada de forma permanente. |
| `DUENA_PASSWORD` | Sí | Contraseña de la dueña. |
| `ADMIN_PASSWORD` | Recomendada | Contraseña del administrador. |
| `APP_PASSWORD` | No | Alternativa a `DUENA_PASSWORD` si solo quieres una contraseña. |
| `LOYVERSE_TOKEN` | No | Token de la API de Loyverse. **Vacío = modo demo.** |

Copia `.env.example` como `.env` para usarlas en local.

### Conectar Loyverse real
En el Back Office de Loyverse: **Integraciones → Tokens de acceso → + Agregar token de acceso**. Copia el token en `LOYVERSE_TOKEN` (en Vercel: *Settings → Environment Variables*, luego *Redeploy*). El indicador «Modo demo» desaparece y el botón **Sincronizar** trae las ventas reales.

> **Antes de quitar el modo demo:** borra los datos de ejemplo. Con Neon: `DELETE FROM estado_app;` en el *SQL Editor* (la app crea el registro vacío otra vez). En local: borra `.data/estado.json`.

> **Verificar con la documentación de Loyverse:** los nombres de campos de la API v1.0 usados en `lib/loyverse.js` (`receipt_number`, `receipt_type`, `cancelled_at`, `total_money`, `line_items`, `payments`, `variants[].default_price`, `variants[].cost`, paginación con `cursor`) se escribieron según la documentación pública. Si Loyverse cambia alguno, el ajuste se hace solo en la función `normalizar()` de ese archivo; el resto del sistema no depende del formato de Loyverse.

---

## 4. Cómo funciona

```
Navegador (public/app.js)
   │  contraseña en cabecera x-app-password
   ▼
/api/login · /api/state · /api/op · /api/sync · /api/consulta   (Vercel Functions)
   │                                   │
   │                                   └── lib/loyverse.js → API Loyverse (o lib/demo.js)
   ▼
lib/domain.js (reglas) · lib/calc.js (dashboard, reportes, cuentas…)
   ▼
lib/store.js → Neon: estado_app(id=1, version, datos JSONB)
```

- **Un documento versionado:** cada escritura hace `UPDATE … WHERE version = $leída`. Si otra persona guardó antes, se recarga y se reintenta (hasta 4 veces). Así la dueña y el administrador pueden trabajar a la vez sin pisarse (RNF05).
- **Operaciones idempotentes:** cada acción viaja con un `opId` único. Si se corta la conexión y se reenvía, no se duplica (RNF04, CU07 A2).
- **Conflictos de edición:** cada registro tiene versión `v`; editar algo que otro cambió devuelve «los datos cambiaron» y la pantalla se recarga.
- **Deshacer (RF20):** se guardan las últimas 15 operaciones. Una sincronización que descuenta stock limpia el historial de deshacer de inventario para no revertir consumos.
- **Sincronización (CU02):** al abrir el panel y con el botón. Si la última fue hace menos de 5 minutos, se omite (el botón fuerza). Descarta duplicados por N.º de recibo, anulados y reembolsos (CU17). Si Loyverse falla, se muestra un aviso y se siguen usando los datos guardados (RNF07).
- **Consumo teórico (RF13):** por cada plato vendido con escandallo se descuenta `cantidad × insumo / rendimiento`.
- **Costo promedio ponderado (CU18):** `(stock × costo actual + cantidad × costo compra) / (stock + cantidad)`.
- **Zona horaria:** Perú (UTC−5) para «hoy», «semana», «mes» y ventas por hora.

---

## 5. Trazabilidad RF → código

| RF | Funcionalidad | Pantalla | Código |
|---|---|---|---|
| RF01 | Acceso con contraseña (dueña / administrador) | Login | `api/login.js`, `lib/http.js` |
| RF02 | Sincronizar ventas desde Loyverse | Botón «Sincronizar» | `api/sync.js`, `lib/loyverse.js`, `applySync` en `lib/domain.js` |
| RF03 | Catálogo de productos y clientes | (automático) | `applySync` |
| RF04 | Dashboard por período | Dashboard | `dashboard` en `lib/calc.js` |
| RF05 | Historial de ventas con filtros | Ventas | `historial` |
| RF06 | Ventas por hora | Ventas | `porHora` |
| RF07 | Reportes + exportar Excel/PDF (CU19) | Reportes | `reporte`, `exportarExcel/PDF` en `public/app.js` |
| RF08 | Proveedores e insumos | Proveedores e insumos | `proveedor.*`, `insumo.*` |
| RF09 | Registrar compra | Compras | `compra.registrar` |
| RF10 | Recepción (completa / parcial) | Compras → Recibir | `recepcion.registrar` |
| RF11 | Inventario y conteo físico | Inventario | `inventario.conteo`, `inventario` |
| RF12 | Mermas con motivo | Mermas | `merma.registrar` |
| RF13 | Consumo teórico por ventas | (automático al sincronizar) | `applySync` |
| RF14 | Escandallos con rendimiento | Escandallos | `receta.guardar`, `costoReceta` |
| RF15 | Rentabilidad por plato | Rentabilidad | `rentabilidad`, `costoPlato` |
| RF16 | Condición de pago y cuentas por pagar | Cuentas por pagar | `cuentasPorPagar` |
| RF17 | Pagos a proveedores | Cuentas → Pagar | `pago.registrar` |
| RF18 | Desempeño de proveedores | Cuentas por pagar | `desempenoProveedores` |
| RF19 | Insumos para reservaciones | Reservaciones | `reservacion.*`, `planReservacion` |
| RF20 | Deshacer | Botón «Deshacer» y avisos | `undo` en `lib/domain.js` |

Los textos de los criterios de aceptación se usan tal cual: «Información no disponible» cuando un plato no tiene costo, «No hay ventas en este período.» en reportes vacíos, y los mensajes de error de merma y pago excesivos.

---

## 6. Estructura

```
api/            login, state, op, sync, consulta  (una función por archivo)
lib/            domain (reglas), calc (consultas), store (Neon/archivo), loyverse, demo, http, time, vista
public/         index.html, styles.css, app.js
test/           pruebas con node:test (+ PGlite para el SQL)
server.js       servidor local que imita a Vercel (npm run dev)
vercel.json     configuración del despliegue
```

## 7. Límites conocidos

- Los dos roles tienen hoy los mismos permisos; el rol se identifica en el servidor y está listo para restringir pantallas si se decide.
- El documento JSONB guarda todas las ventas. Para el volumen de una cevichería (cientos de ventas al día) sobra; si crece a varios años de historia, conviene archivar ventas antiguas en una tabla aparte.
- Chart.js, SheetJS y jsPDF se cargan desde jsDelivr: sin internet en el navegador, los gráficos y la exportación no aparecen (los datos sí).
