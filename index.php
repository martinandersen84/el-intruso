<?php
// index.php: la web del juego con varios móviles (lo que hace está en app.js)
require __DIR__ . '/lib.php';
header('Cache-Control: no-cache');
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>El Intruso</title>
    <link rel="stylesheet" href="<?= e(conVersion('estilos.css')) ?>">
</head>
<body>
    <h1>El Intruso</h1>
    <div class="container">
        <div id="error" class="aviso aviso-error hidden" role="alert"></div>

        <!-- Menú principal -->
        <section id="menu">
            <p class="suave centro">Todos tienen la misma palabra menos uno: el intruso. Cada uno juega con su móvil.</p>
            <a href="#crear" class="btn btn-main btn-grande">Crear partida</a>
            <a href="#unirse" class="btn btn-green btn-grande">Unirme a una partida</a>
            <a href="#instrucciones" class="btn btn-gray btn-grande">Instrucciones</a>
            <div class="enlaces">
                <a href="un-movil.php">Jugar con un solo móvil</a>
                <a href="editar.php">Editar palabras</a>
            </div>
        </section>

        <!-- Crear partida: solo el nombre (y el tema) -->
        <section id="crear" class="hidden">
            <h2>Crear partida</h2>
            <label class="campo" for="nombre-crear">Tu nombre</label>
            <input id="nombre-crear" type="text" class="textInput" maxlength="20" autocomplete="nickname">
            <fieldset class="temas">
                <legend class="campo">Temas de las palabras</legend>
                <div id="temas-crear">
                    <label class="tema-opcion"><input type="checkbox" value="general" checked> <span><strong>General</strong></span></label>
                </div>
            </fieldset>
            <p class="suave nota">Si marcas varios, en cada ronda la palabra sale de uno de ellos al azar.</p>
            <button id="crear-btn" type="button" class="btn btn-main">Crear partida</button>
            <button type="button" class="btn btn-gray volver">Volver</button>
        </section>

        <!-- Unirse a una partida escribiendo el código -->
        <section id="unirse" class="hidden">
            <h2>Unirme a una partida</h2>
            <label class="campo" for="nombre-unirse">Tu nombre</label>
            <input id="nombre-unirse" type="text" class="textInput" maxlength="20" autocomplete="nickname">
            <label class="campo" for="codigo">Código de la partida</label>
            <input id="codigo" type="text" class="textInput codigoInput" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="000000" autocomplete="off">
            <p class="suave nota">Pide el código al anfitrión: le sale en su pantalla al crear la partida.</p>
            <button id="unirse-btn" type="button" class="btn btn-green">Unirme</button>
            <button type="button" class="btn btn-gray volver">Volver</button>
        </section>

        <!-- Entrada por enlace o QR: el código ya viene puesto -->
        <section id="enlace" class="hidden">
            <h2>Te unes a la partida</h2>
            <div id="codigo-enlace" class="codigo"></div>
            <label class="campo" for="nombre-enlace">Tu nombre</label>
            <input id="nombre-enlace" type="text" class="textInput" maxlength="20" autocomplete="nickname">
            <button id="enlace-btn" type="button" class="btn btn-green">Unirme</button>
            <button id="cancelar-enlace" type="button" class="btn btn-gray">Cancelar</button>
        </section>

        <!-- Instrucciones -->
        <section id="instrucciones" class="hidden instrucciones">
            <h2>Cómo se juega</h2>

            <h3>El objetivo</h3>
            <p>Todos reciben la misma palabra secreta menos uno: el <strong>intruso</strong>, que no la conoce. Los demás tienen que descubrir quién es, y el intruso tiene que pasar desapercibido.</p>

            <h3>Preparar la partida</h3>
            <ol>
                <li>Una persona pulsa <strong>Crear partida</strong>, escribe su nombre y marca los temas. Será el anfitrión.</li>
                <li>Le sale un código de 6 números y un QR. Los demás escanean el QR con la cámara del móvil, o pulsan <strong>Unirme a una partida</strong> y escriben el código.</li>
                <li>Hacen falta al menos 3 jugadores, pero es más divertido a partir de 4.</li>
            </ol>

            <h3>Cada ronda</h3>
            <ol>
                <li>El anfitrión pulsa <strong>Empezar</strong>. Cada uno toca su tarjeta para ver su palabra sin que nadie más vea la pantalla. El intruso ve «Eres el intruso».</li>
                <li>Empezando por quien diga la web y siguiendo en círculo, cada uno dice una palabra o una frase corta relacionada con la palabra secreta, sin decirla.</li>
                <li>El intruso escucha a los demás e improvisa algo que encaje.</li>
                <li>Podéis dar una vuelta o varias antes de votar.</li>
            </ol>
            <p class="consejo">Ojo con las pistas: si son demasiado claras, el intruso adivinará la palabra; si son demasiado raras, sospecharán de ti.</p>

            <h3>La votación</h3>
            <p>El anfitrión abre la votación y cada uno vota en su móvil a quien cree que es el intruso. Se puede cambiar el voto hasta que se cierre. Cuando han votado todos, sale el resultado: quién era el intruso y cuál era la palabra.</p>

            <h3>Puntos</h3>
            <ul>
                <li>Si el más votado es el intruso (sin empate), quienes le votaron ganan <strong>1 punto</strong>.</li>
                <li>Si no, el intruso gana <strong>2 puntos</strong>.</li>
            </ul>
            <p>Se juegan las rondas que queráis. Gana quien tenga más puntos cuando el anfitrión termine la partida.</p>

            <h3>Temas</h3>
            <p>Al crear la partida se marcan los temas con los que jugar: general, películas, series, música… Si se marca solo uno, todas las palabras son de ese tema. Si se marcan varios, en cada ronda la palabra sale de uno de ellos al azar, con las mismas posibilidades para cada tema. El anfitrión puede cambiar los temas entre rondas.</p>

            <h3>Más cosas</h3>
            <ul>
                <li>Quien entra con una ronda empezada juega desde la siguiente.</li>
                <li>Si se cierra el navegador, al volver a abrir la web sigues en tu partida.</li>
                <li>El anfitrión puede quitar a quien se haya ido. Si se va el anfitrión, otro jugador pasa a serlo.</li>
                <li>Las partidas que llevan mucho rato sin moverse se cierran solas.</li>
            </ul>

            <button type="button" class="btn btn-gray volver">Volver</button>
        </section>

        <!-- Partida: se dibuja desde app.js según la fase -->
        <section id="partida" class="hidden">
            <div id="contenido"></div>
            <button id="salir" type="button" class="btn btn-gray" style="margin-top: 18px">Salir de la partida</button>
        </section>
    </div>

    <script src="<?= e(conVersion('qr.js')) ?>"></script>
    <script src="<?= e(conVersion('app.js')) ?>"></script>
</body>
</html>
