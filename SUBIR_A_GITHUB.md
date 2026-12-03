# Entrega del Módulo 6 · Semana

## Para quien recibe el ZIP

1. Extrae el archivo ZIP.
2. Abre la carpeta `agenda-semanal`, donde están `README.md`, `Dockerfile` y `compose.yaml`.
3. Para ejecutar con Docker, abre una terminal en esa carpeta y ejecuta:

   ```bash
   docker compose up --build -d
   ```

4. Abre **http://127.0.0.1:8020**. La documentación de la API está en **http://127.0.0.1:8020/docs**.

Necesitas Docker con soporte para contenedores Linux y conexión a Internet para construir la imagen por primera vez. Para ejecutar directamente con Python, sigue el `README.md` o utiliza `INICIAR.cmd` en Windows con Python instalado.

El ZIP incluye el código, la interfaz, las pruebas, las dependencias y la configuración Docker. La base de datos y los diez eventos de ejemplo se crean al iniciar. Las instalaciones y los datos de la agenda de quien preparó el paquete se conservan en su equipo.

## Subir a un repositorio nuevo en GitHub

Necesitas una cuenta de GitHub, Git instalado y acceso de escritura al repositorio que crearás.

1. Crea un repositorio vacío llamado `agenda-semanal` en GitHub. Elige su visibilidad. Deja sin seleccionar la creación de README, `.gitignore` y licencia, porque el proyecto ya incluye sus propios archivos de inicio.
2. Abre una terminal **dentro de la carpeta extraída `agenda-semanal`**.
3. Ejecuta estos comandos, reemplazando `USUARIO` por el usuario u organización de destino:

   ```bash
   git init -b main
   git add .
   git commit -m "Entrega Modulo 6: agenda semanal"
   git remote add origin https://github.com/USUARIO/agenda-semanal.git
   git push -u origin main
   ```

Si Git solicita tu nombre y correo para el primer commit, configúralos para este proyecto:

```bash
git config user.name "Tu nombre"
git config user.email "Tu correo de GitHub"
```

Después repite el comando `git commit` y continúa con `git remote add` y `git push`. Si se solicita autenticación, usa el método configurado en tu instalación de Git.

4. Abre el repositorio y comprueba que `app/`, `tests/`, `README.md`, `Dockerfile`, `compose.yaml` y `requirements.txt` estén directamente en su raíz.

El `.gitignore` incluido excluye entornos virtuales, bases de datos locales, archivos de configuración privados y temporales. El repositorio contiene todo lo necesario para instalar o construir la aplicación siguiendo el README.

## Comprobar la entrega

Las instrucciones para ejecutar las pruebas están en la sección **Verificar** del README. La entrega original pasó 29 pruebas y se comprobó su arranque y persistencia con Docker.
