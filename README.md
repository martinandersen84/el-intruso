# El Intruso

Juego de grupo para el móvil: todos reciben la misma palabra menos uno, el intruso, que tiene que disimular.

## Cómo se juega

1. Escribe los nombres de los jugadores (de 3 a 16).
2. Pasad el móvil: cada uno pulsa su nombre y, tras una cuenta atrás, ve su palabra (o «Intruso») durante 2 segundos.
3. Por turnos, cada jugador dice algo relacionado con la palabra sin revelarla.
4. Votad quién es el intruso y pulsad «Revelar intruso».

## Archivos

- `intruso.php`: el juego (PHP + HTML + JS en un solo archivo).
- `palabras.txt`: lista de palabras, una por línea. Se puede editar desde el botón «Editar Palabras», con contraseña. Al guardar se quitan los espacios sobrantes, las líneas vacías y las palabras repetidas, y se ordena la lista.
- `config.example.php`: plantilla de la configuración.

## Despliegue

Necesita un servidor con PHP 7.2 o superior y permiso de escritura sobre `palabras.txt`. Estaba publicado en `prev.ideaalab.com/intruso/`.

Para poder editar las palabras desde la web, copia `config.example.php` como `config.php` en la misma carpeta y pon la contraseña en `clave_editor`. `config.php` no se sube al repositorio. Sin él, el juego funciona igual, pero el editor queda desactivado.
