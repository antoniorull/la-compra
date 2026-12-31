# Cómo aportar

Gracias por querer mejorar La compra. Valen los avisos de fallos, las ideas, la documentación y el código.

## Antes de empezar
- **Fallo o idea:** abre una [incidencia](../../issues/new). Busca antes si ya existe.
- **Cambio grande** (pantallas, datos, dependencias): coméntalo en una incidencia antes de programar, para no trabajar en balde.
- **Fallo de seguridad:** no abras una incidencia pública; usa *Security → Report a vulnerability*.

## Enviar una mejora
1. Haz un *fork* del repositorio y clónalo.
2. Crea una rama desde `main`: `git switch -c arregla-cantidad`.
3. Haz el cambio, con sus tests.
4. Pasa los tests: `docker compose run --rm --build test`.
5. Sube la rama a tu *fork* y abre un *pull request* contra `main`, explicando qué cambia y por qué. Si toca la interfaz, añade una captura en tamaño de móvil.

Un *pull request* por cosa: se revisan antes y mejor.

## Normas del proyecto
- Ligero: un contenedor, SQLite, JavaScript sin paso de compilación.
- El navegador no pide nada a terceros (ni fuentes ni analítica).
- Primero el móvil (desde 320 px), botones táctiles de 44 px y contraste AA.
- Toda regla de negocio lleva tests.
- Interfaz y documentación en español; identificadores de código en inglés.

## Licencia
Al aportar aceptas que tu contribución se publique bajo la [licencia MIT](LICENSE) del proyecto.
