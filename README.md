# La compra

[![Licencia: MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Lista de la compra y menús de la semana, compartidos por la gente de casa y alojados en tu propio equipo. Sin cuentas en la nube, sin anuncios y sin analítica.

<p>
  <img src="docs/lista.png" width="260" alt="Lista de la compra compartida">
  <img src="docs/menus.png" width="260" alt="Menús de la semana">
  <img src="docs/plato.png" width="260" alt="Ficha de un plato con sus ingredientes">
</p>

## Para qué sirve

- **Lista compartida.** Cada persona elige quién es, apunta lo que falta y lo marca al comprarlo. Los cambios de los demás aparecen solos en unos segundos.
- **Menús.** Planifica comida y cena de cada semana con tus platos, o repite la semana anterior.
- **Del menú a la lista.** «Comprar lo que falta» apunta los ingredientes que no tienes.
- **Sabe lo que hay en casa.** Lo estima según cada cuánto compras cada producto, y puedes corregirlo a mano.
- **Orden.** Fichas de producto (marca, categoría, formato), histórico de compras y fusión de duplicados.

Está pensada para un solo hogar y para usarse desde el móvil (se puede añadir a la pantalla de inicio). La interfaz está en español. No maneja precios ni funciona sin conexión.

> [!WARNING]
> **La web no tiene contraseñas.** Quien llegue a ella puede ver y cambiar todo. Por eso solo escucha en `127.0.0.1`: si la sacas de tu equipo, ponla detrás de algo que pida autenticación. No la expongas directamente a internet.

## Instalación

Necesitas [Docker](https://docs.docker.com/get-docker/) con Docker Compose v2, y Git.

```bash
git clone https://github.com/antoniorull/la-compra.git
cd la-compra
mkdir -p data/copias          # antes de arrancar, para que no la cree Docker como root
docker compose up -d --build
```

Abre <http://127.0.0.1:8090>.

El contenedor se ejecuta con el usuario `1000`. Si el tuyo es otro (`id -u`) o la app no arranca, dale permisos sobre los datos: `sudo chown -R 1000:1000 data`.

### Configuración

Opcional. Copia `.env.example` a `.env`:

| Variable | Para qué | Por defecto |
|---|---|---|
| `TZ` | Zona horaria, que decide cuándo cambia el día | `Europe/Madrid` |
| `COPIAS_DIR` | Carpeta de las copias diarias (debe poder escribir el usuario `1000`) | `./data/copias` |

Para usar otro puerto, cambia `8090` en `docker-compose.yml`.

### Usarla desde fuera del equipo

Publícala con un proxy inverso o un túnel **con autenticación**, apuntando a `http://localhost:8090`. Por ejemplo [Pangolin](https://github.com/fosrl/pangolin) (recurso HTTPS con autenticación activada), Caddy o nginx con autenticación básica, o una red privada como Tailscale.

### Actualizar

```bash
git pull
docker compose up -d --build
```

## Datos y copias

- Todo está en una base SQLite: `data/compra.db`.
- Cada día se guarda una copia y se conservan las 14 últimas. Con `COPIAS_DIR` puedes llevarlas a otro disco.
- Para restaurar: `docker compose down`, copia `compra-AAAA-MM-DD.db` sobre `data/compra.db`, borra `data/compra.db-wal` y `data/compra.db-shm` si existen y arranca de nuevo.

## Desarrollo

Python 3.12 con FastAPI, SQLite y JavaScript sin compilación.

```bash
docker compose run --rm --build test    # tests
docker compose up -d --build            # aplicar cambios
```

| Ruta | Contenido |
|---|---|
| `app/main.py` | API y copia diaria |
| `app/logic.py` | Reglas de la lista, los menús y los duplicados |
| `app/db.py` | Esquema SQLite |
| `app/static/` | Interfaz web |
| `tests/` | Tests |
| `design/` | Maquetas de referencia |

## Cómo aportar

Las mejoras son bienvenidas:

1. Abre una [incidencia](https://github.com/antoniorull/la-compra/issues/new) para contar el fallo o la idea (imprescindible si el cambio es grande).
2. Haz un *fork* y crea una rama desde `main`.
3. Haz el cambio con sus tests y comprueba que pasan.
4. Abre un *pull request* explicando qué cambia y por qué.

Los detalles y las normas del proyecto están en [CONTRIBUTING.md](CONTRIBUTING.md). Los fallos de seguridad, mejor en privado desde *Security → Report a vulnerability*.

## Licencia

[MIT](LICENSE). Las fuentes incluidas de terceros conservan la suya: ver [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
