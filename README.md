# El Intruso

Juego de grupo: todos reciben la misma palabra menos uno, el intruso, que tiene que disimular. Se puede jugar cada uno con su móvil o pasándose un solo móvil.

Se juega en **https://intruso.martinandersen.es**.

## Cómo se juega

1. Una persona entra en la web, pulsa **Crear partida**, escribe su nombre y marca los temas con los que jugar. Le salen un código de 6 números y un QR.
2. Los demás escanean el QR con la cámara del móvil (se abre la web lista para poner el nombre y entrar) o pulsan **Unirme a una partida** y escriben el código.
3. Con 3 o más jugadores, quien creó la partida pulsa **Empezar**. Cada uno toca su tarjeta para ver su palabra; el intruso ve «Eres el intruso». La tarjeta se tapa sola a los 3 segundos y se puede volver a mirar.
4. Por turnos, cada uno dice algo relacionado con la palabra sin decirla. La web indica quién empieza.
5. Quien creó la partida abre la votación y cada uno vota en su móvil quién cree que es el intruso. Cuando han votado todos, sale el resultado.

**Puntos:** si pillan al intruso (el más votado, sin empate), cada uno que le votó gana 1 punto. Si no, el intruso gana 2.

Se pueden jugar varias partidas a la vez, cada una con su código. Quien entra a mitad de una ronda juega desde la siguiente. Si alguien cierra el móvil y vuelve a abrir la web, sigue en su partida. Las instrucciones completas están en la propia web.

### Con un solo móvil

En el menú, **Jugar con un solo móvil**: se escriben los nombres y se marcan los temas, y el móvil va pasando de mano en mano. Cada uno pulsa «Soy …» y mira su palabra a solas (también se tapa a los 3 segundos); después se habla por turnos, empezando por quien diga la pantalla, y para votar cada uno vota en secreto y pasa el móvil. Los puntos son los mismos que con varios móviles. La partida se guarda en el propio navegador, así que se puede cerrar y seguir luego; al servidor solo se le piden las palabras de los temas.

## Palabras y temas

Las palabras están en la carpeta `palabras/`, un archivo `.txt` por tema, con una palabra por línea. La primera línea es el nombre del tema y la segunda, una descripción corta; las dos se ven en la web al crear la partida:

```
# Películas
# Títulos, personajes, actores y directores de cine.
Titanic
Star Wars
...
```

- Los temas son `general.txt` (un poco de todo), `peliculas.txt`, `series.txt`, `musica.txt` y `deportes.txt`.
- Al crear la partida se marcan los temas con los que jugar, y el anfitrión puede cambiarlos entre rondas. Con varios temas, en cada ronda se elige primero uno al azar, todos con las mismas posibilidades aunque tengan más o menos palabras, y luego una palabra suya. Una palabra que está en dos temas marcados cuenta solo para uno.
- Para añadir un tema basta con subir un archivo nuevo con su `# Nombre` y su `# Descripción` en las dos primeras líneas; el nombre del archivo solo puede llevar minúsculas sin tildes, números, `-` y `_`. Para quitar un tema, se borra su archivo.
- Las listas se pueden editar desde `editar.php` (con contraseña) o directamente en el servidor. En una partida no se repiten palabras hasta que se han usado todas.

## Archivos

- `index.php`, `app.js`, `estilos.css`: la web del juego, con varios móviles y con uno solo. Está pensada para el móvil: cada pantalla cabe entera sin desplazarse (salvo las instrucciones o con muchos jugadores). Las páginas piden `app.js`, `qr.js`, `estilos.css` y `favicon.svg` con su fecha de cambio (`?v=...`), para que al subir una versión nueva ni el navegador ni Cloudflare sirvan la copia vieja.
- `api.php`: guarda las partidas y responde a los móviles. Cada partida es un archivo JSON en `partidas/`; no hay base de datos. Con un solo móvil solo se usa para pedir las palabras (`palabras`).
- `qr.js`: generador de códigos QR propio, sin librerías externas.
- `favicon.svg`: el icono de la web.
- `editar.php`: editor de las listas de palabras, con contraseña.
- `lib.php`: funciones comunes.
- `palabras/`: las listas de palabras.
- `config.example.php`: plantilla de la configuración.

## Seguridad de los códigos

Los códigos tienen 6 cifras (un millón de combinaciones) y, además, cada conexión tiene un límite:

- Tras **10 códigos que no existen en 15 minutos**, esa conexión no puede unirse a ninguna partida ni probar más códigos hasta que pasen 15 minutos sin fallar. Quien ya está jugando sigue jugando con normalidad.
- Cada conexión puede crear como mucho **20 partidas por hora**, y no puede haber más de 1000 abiertas a la vez.

Así, con 10 partidas abiertas a la vez, alguien que pruebe códigos al azar desde una conexión tardaría de media más de tres meses en acertar uno. Aun así, el anfitrión ve siempre quién hay en la partida y puede quitar a quien no conozca. Los registros de intentos se guardan en `partidas/.limites/` sin la IP en claro y se borran solos al cabo de una hora.

## Partidas inactivas

Las partidas que llevan un tiempo sin cambios (por defecto 2 horas, `minutos_inactividad` en `config.php`) se cierran y su archivo se borra. La limpieza la hace `api.php` sola, como mucho una vez por minuto, aprovechando cualquier visita; no hace falta cron. Una partida también se borra en cuanto se van todos sus jugadores.

## Despliegue

Necesita PHP 7.2 o superior. Basta con subir los archivos a una carpeta del servidor.

1. Sube todo menos `config.example.php` (que es opcional) a la carpeta de la web.
2. Copia `config.example.php` como `config.php` y pon la contraseña del editor en `clave_editor`. `config.php` no se sube al repositorio. Sin él, el juego funciona igual, pero el editor queda desactivado.
3. PHP tiene que poder escribir en la carpeta `palabras/` (para el editor) y en la carpeta `partidas/`. Esta última lleva un `.htaccess` que impide leer las partidas desde la web; si el servidor no usa `.htaccess` (por ejemplo, nginx), pon `dir_partidas` en `config.php` fuera de la carpeta pública.

Los móviles preguntan el estado a `api.php` cada segundo y medio mientras la web está abierta y visible.

Detrás de un proxy como Cloudflare, el límite de intentos necesita que PHP vea la IP real del visitante en `REMOTE_ADDR` (en el servidor actual ya es así).
