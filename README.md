# El Intruso

Juego de grupo: todos reciben la misma palabra menos uno, el intruso, que tiene que disimular. Cada jugador usa su propio móvil.

## Cómo se juega

1. Una persona entra en la web, escribe su nombre y pulsa **Crear partida**. Le sale un código de 4 números y un QR.
2. Los demás escanean el QR con la cámara del móvil (se abre la web con el código puesto) o entran en la web y escriben el código.
3. Con 3 o más jugadores, quien creó la partida pulsa **Empezar**. Cada uno toca su tarjeta para ver su palabra; el intruso ve «Eres el intruso».
4. Por turnos, cada uno dice algo relacionado con la palabra sin decirla. La web indica quién empieza.
5. Quien creó la partida abre la votación y cada uno vota en su móvil quién cree que es el intruso. Cuando han votado todos, sale el resultado.

**Puntos:** si pillan al intruso (el más votado, sin empate), cada uno que le votó gana 1 punto. Si no, el intruso gana 2.

Se pueden jugar varias partidas a la vez, cada una con su código. Quien entra a mitad de una ronda juega desde la siguiente. Si alguien cierra el móvil y vuelve a abrir la web, sigue en su partida.

También está el modo original, **un solo móvil** que pasa de mano en mano (`un-movil.php`).

## Archivos

- `index.html`, `app.js`, `estilos.css`: la web del juego con varios móviles.
- `api.php`: guarda las partidas y responde a los móviles. Cada partida es un archivo JSON en `partidas/`; no hay base de datos.
- `qr.js`: generador de códigos QR propio, sin librerías externas.
- `un-movil.php`: el juego con un solo móvil.
- `editar.php`: editor de la lista de palabras, con contraseña.
- `lib.php`: funciones comunes.
- `palabras.txt`: lista de palabras, una por línea. En una partida no se repiten palabras hasta que se han usado todas.
- `config.example.php`: plantilla de la configuración.

## Partidas inactivas

Las partidas que llevan un tiempo sin cambios (por defecto 2 horas, `minutos_inactividad` en `config.php`) se cierran y su archivo se borra. La limpieza la hace `api.php` sola, como mucho una vez por minuto, aprovechando cualquier visita; no hace falta cron. Una partida también se borra en cuanto se van todos sus jugadores.

## Despliegue

Necesita PHP 7.2 o superior. Basta con subir los archivos a una carpeta del servidor.

1. Sube todo menos `config.example.php` (que es opcional) a la carpeta de la web.
2. Copia `config.example.php` como `config.php` y pon la contraseña del editor en `clave_editor`. `config.php` no se sube al repositorio. Sin él, el juego funciona igual, pero el editor queda desactivado.
3. PHP tiene que poder escribir en `palabras.txt` (para el editor) y en la carpeta `partidas/`. La carpeta lleva un `.htaccess` que impide leer las partidas desde la web; si el servidor no usa `.htaccess` (por ejemplo, nginx), pon `dir_partidas` en `config.php` fuera de la carpeta pública.

Los móviles preguntan el estado a `api.php` cada segundo y medio mientras la web está abierta y visible.
