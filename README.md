# Semana · Agenda semanal

Trabajo Módulo 6: webapp en español con **Python, FastAPI, Uvicorn y Docker**. Un único servidor sirve la interfaz HTML/CSS/JavaScript y la API REST. SQLite conserva los eventos entre reinicios, sin necesitar otra base de datos.

El proyecto es independiente y está listo para compartir como ZIP o subir como repositorio. Consulta [SUBIR_A_GITHUB.md](SUBIR_A_GITHUB.md) para publicarlo en GitHub.

## Iniciar en Windows

Abre **INICIAR.cmd** en esta carpeta. Después entra a **http://127.0.0.1:8020**. Detén el servidor con `Ctrl+C`. El iniciador crea un entorno virtual e instala las dependencias cuando faltan; esa primera instalación requiere Internet.

Si la agenda ya está funcionando con Docker, entra directamente a esa URL. Para cambiar a ejecución local, primero ejecuta `docker compose down` desde esta carpeta y luego abre el iniciador.

También puedes iniciar desde PowerShell, en esta carpeta:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8020 --reload
```

Necesita Python 3.12 o superior. Si `py -3.12` no está disponible, usa la ruta de tu instalación de Python. En macOS/Linux:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8020 --reload
```

## Uso

- Navega por semanas con los controles del calendario, el botón **Hoy** o el calendario lateral.
- Crea eventos con **Nuevo evento**, la tecla **N** o un espacio libre del calendario.
- Haz clic en un evento para editar nombre, fecha, horario, categoría, lugar y notas, o eliminarlo con confirmación.
- Marca eventos completados en el formulario o en la vista **Lista**.
- Filtra por Trabajo, Personal, Estudio y Bienestar. La búsqueda revisa título, lugar y notas de la semana; `/` enfoca el buscador.
- El resumen muestra todos los eventos de la semana, aunque haya filtros activos. El tiempo planificado suma las duraciones; los eventos que se superponen se suman individualmente.
- Los horarios que coinciden se permiten, se advierten en el formulario cuando los eventos están en la semana cargada, y aparecen en columnas separadas. Los horarios deben empezar y terminar en el mismo día.
- **Exportar semana** descarga todos los eventos de esa semana en formato `.ics`, importable en calendarios compatibles. Usa horas locales sin zona fija: al importar, selecciona la misma zona horaria del navegador.
- En pantallas pequeñas puedes deslizar el calendario horizontalmente o usar **Lista**. Los formularios admiten teclado y cierre con Escape.

La primera ejecución carga diez eventos de ejemplo en la semana actual de Chile. La franja de ejemplos permite quitarlos. Los eventos creados o modificados por ti se conservan; los ejemplos no reaparecen al reiniciar. Para iniciar una base nueva sin ejemplos, define `AGENDA_SEED_DEMO=0` antes de la primera ejecución.

## API REST

Documentación interactiva: **http://127.0.0.1:8020/docs**. Esquema OpenAPI: `/openapi.json`.

| Método | Ruta | Acción |
| --- | --- | --- |
| GET | `/api/health` | Comprobar servidor y conexión con SQLite |
| GET | `/api/events` | Consultar un rango de fechas; por defecto, la semana actual |
| POST | `/api/events` | Crear un evento |
| GET | `/api/events/{id}` | Obtener un evento |
| PATCH | `/api/events/{id}` | Modificar uno o varios campos |
| DELETE | `/api/events/{id}` | Eliminar un evento |
| DELETE | `/api/demo` | Quitar los ejemplos que no hayas modificado |

Consulta: `GET /api/events?start=2026-11-30&end=2026-12-07&category=estudio&q=proyecto&completed=false`. `start` se incluye y `end` se excluye; el máximo por consulta es 93 días. Los filtros son opcionales. La respuesta contiene `start`, `end` y `events`.

Crear un evento:

```json
{
  "title": "Proyecto Módulo 6",
  "date": "2026-12-02",
  "start_time": "11:00",
  "end_time": "12:30",
  "category": "estudio",
  "location": "UAI",
  "notes": "Revisar la API y el Dockerfile",
  "completed": false
}
```

En PowerShell:

```powershell
$evento = @{
    title = 'Proyecto Modulo 6'
    date = '2026-12-02'
    start_time = '11:00'
    end_time = '12:30'
    category = 'estudio'
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8020/api/events -ContentType 'application/json' -Body $evento
```

La creación devuelve HTTP 201 y la cabecera `Location`. La eliminación devuelve 204, un evento inexistente devuelve 404 y datos inválidos devuelven 422. Los títulos tienen hasta 120 caracteres, las notas 2000 y los lugares 180. Las consultas SQL usan parámetros y los textos se escapan al mostrarlos en la interfaz.

## Docker

Con Docker Desktop abierto y el motor de contenedores Linux disponible, detén la ejecución local para liberar el puerto y ejecuta:

```powershell
docker compose up --build -d
docker compose ps
```

Abre **http://127.0.0.1:8020**. Para detener:

```powershell
docker compose down
```

Los eventos permanecen en el volumen `agenda-data`; `down` conserva ese volumen. Para construir sin Compose:

```powershell
docker build -t semana-agenda .
docker run --rm -p 127.0.0.1:8020:8000 -v agenda-data:/data semana-agenda
```

La imagen usa Python 3.12 slim, Uvicorn, un usuario sin privilegios y una comprobación de salud. Compose monta el almacenamiento persistente, publica el puerto solo en localhost y configura la aplicación con sistema de archivos de solo lectura y un directorio temporal.

## Datos y configuración

| Variable | Valor predeterminado | Función |
| --- | --- | --- |
| `AGENDA_DB_PATH` | `.data/agenda.sqlite3` | Ruta de la base SQLite; `/data/agenda.sqlite3` en Docker |
| `AGENDA_SEED_DEMO` | `1` | Cargar ejemplos únicamente al inicializar una base nueva |

Las horas de los eventos son locales. La interfaz usa la fecha y zona del navegador; la semana de ejemplo y la consulta API sin fechas usan `America/Santiago`. El paquete `tzdata` permite usar esa zona también en Windows.

La ejecución local guarda en `.data/agenda.sqlite3` y Docker guarda en su volumen: son almacenes independientes. Elige una modalidad para conservar tus planes en el mismo lugar.

Es una agenda personal compartida por quienes accedan a esta instancia: no incluye cuentas ni separación de usuarios. Los iniciadores y Compose la exponen únicamente en el equipo local. No necesita claves API ni acceso a servicios de calendarios. Las tipografías de Google Fonts son opcionales; si no hay conexión, se usan fuentes del sistema. La documentación Swagger carga sus recursos desde CDN.

## Verificar

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
node --check app/static/app.js
docker compose config --quiet
```

Las pruebas usan bases temporales independientes. Cubren creación, edición parcial, eliminación, rangos y filtros, validaciones, persistencia, limpieza de ejemplos, superposición de eventos y disponibilidad de la interfaz y de OpenAPI.

Verificación de la entrega: **29 pruebas aprobadas**, revisión de la interfaz en escritorio y móvil, exportación de diez eventos a ICS y construcción y arranque reales con Docker. También se comprobó que un evento persiste después de reiniciar el contenedor; los eventos temporales de prueba se retiraron.

## Estructura y funcionamiento

```text
Navegador (HTML + CSS + JavaScript)
       │ solicitudes HTTP /api
       ▼
Uvicorn → FastAPI → validación con Pydantic → SQLite
```

```text
app/
  main.py             # Aplicación FastAPI y endpoints REST
  models.py           # Validación de eventos y contratos de respuesta
  database.py         # Persistencia SQLite y ejemplos iniciales
  static/
    index.html        # Interfaz en español
    styles.css        # Diseño responsive
    app.js            # Calendario, formularios y consumo de API
    favicon.svg
tests/test_api.py     # Pruebas con bases temporales
Dockerfile
compose.yaml
requirements.txt
requirements-dev.txt
INICIAR.cmd
```

Referencias: [archivos estáticos en FastAPI](https://fastapi.tiangolo.com/tutorial/static-files/), [pruebas de inicio y cierre](https://fastapi.tiangolo.com/advanced/testing-events/).
