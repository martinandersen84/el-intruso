<?php
// index.php: la web del juego, con varios móviles o con uno solo (lo que hace está en app.js)
require __DIR__ . '/lib.php';
header('Cache-Control: no-cache');
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="theme-color" content="#1a1240">
    <meta name="description" content="Juego de grupo: todos tienen la misma palabra menos uno, el intruso.">
    <title>El Intruso</title>
    <link rel="icon" type="image/svg+xml" href="<?= e(conVersion('favicon.svg')) ?>">
    <link rel="stylesheet" href="<?= e(conVersion('estilos.css')) ?>">
</head>
<body>
<div class="app">
    <header id="cabecera" class="cabecera" hidden>
        <button id="atras" class="cab-boton" type="button"><span class="flecha" aria-hidden="true">‹</span> <span id="atras-texto">Volver</span></button>
        <div id="titulo" class="cab-titulo"></div>
        <button id="chip-codigo" class="chip-codigo" type="button" aria-label="Ver el código y el QR de la partida" hidden>
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm8-2h3v3h-3zm3 3h3v3h-3zm3-3h2v3h-2zm-6 6h3v2h-3zm6 0h2v2h-2z"/></svg>
            <span id="chip-codigo-texto"></span>
        </button>
        <button id="salir" class="cab-boton" type="button" hidden>Salir</button>
    </header>

    <main class="contenedor">
        <!-- Menú principal -->
        <section id="menu" class="pantalla">
            <div class="cuerpo menu">
                <div class="portada centrado">
                    <svg class="logo-grande" viewBox="0 0 64 64" aria-hidden="true">
                        <path d="M18 28C18 15 22 9 32 9s14 6 14 19z" fill="#ffd23f"/>
                        <path d="M28 10q4 5 8 0" fill="none" stroke="#c49300" stroke-width="2"/>
                        <rect x="18" y="21" width="28" height="6" fill="#ff4f9a"/>
                        <ellipse cx="32" cy="29" rx="27" ry="6" fill="#ffd23f"/>
                        <circle cx="22" cy="43.5" r="9" fill="#1a1240" stroke="#fff" stroke-width="4"/>
                        <circle cx="42" cy="43.5" r="9" fill="#1a1240" stroke="#fff" stroke-width="4"/>
                        <path d="M30 42.5q2-3 4 0" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>
                        <circle cx="19" cy="41" r="2" fill="#fff" opacity=".7"/>
                        <circle cx="39" cy="41" r="2" fill="#fff" opacity=".7"/>
                    </svg>
                    <h1 class="marca">El Intruso</h1>
                    <p class="lema">Todos tenéis la misma palabra… menos uno.</p>
                </div>
                <nav class="menu-botones">
                    <p class="grupo">Cada uno con su móvil</p>
                    <a href="#crear" class="boton"><span class="emoji" aria-hidden="true">✨</span>Crear partida</a>
                    <a href="#unirse" class="boton turquesa"><span class="emoji" aria-hidden="true">📲</span>Unirme a una partida</a>
                    <p class="grupo">Pasándoos un solo móvil</p>
                    <a href="#un-movil" class="boton rosa"><span class="emoji" aria-hidden="true">🤝</span><span id="texto-local">Jugar con un solo móvil</span></a>
                    <a href="#instrucciones" class="boton fantasma"><span class="emoji" aria-hidden="true">📖</span>Instrucciones</a>
                </nav>
                <p class="pie"><a href="editar.php">Editar palabras</a></p>
            </div>
        </section>

        <!-- Crear partida: el nombre y los temas -->
        <section id="crear" class="pantalla" hidden>
            <div class="cuerpo">
                <div class="campo">
                    <label class="etiqueta" for="nombre-crear">Tu nombre</label>
                    <input id="nombre-crear" type="text" class="entrada" maxlength="20" autocomplete="nickname" enterkeyhint="go" placeholder="¿Cómo te llamas?">
                </div>
                <div class="campo">
                    <span class="etiqueta">Temas de las palabras</span>
                    <div id="temas-crear">
                        <div class="temas-rejilla">
                            <label class="tema"><input type="checkbox" value="general" checked><span class="tema-caja"><span class="tema-cabeza"><span class="tema-icono" aria-hidden="true">🎲</span><span class="tema-nombre">General</span><span class="tema-check" aria-hidden="true"></span></span></span></label>
                        </div>
                    </div>
                </div>
                <p class="nota">Si marcas varios, en cada ronda la palabra sale de uno de ellos al azar.</p>
            </div>
            <div class="acciones">
                <button id="crear-btn" type="button" class="boton">Crear partida</button>
            </div>
        </section>

        <!-- Unirse a una partida escribiendo el código -->
        <section id="unirse" class="pantalla" hidden>
            <div class="cuerpo">
                <div class="campo">
                    <label class="etiqueta" for="nombre-unirse">Tu nombre</label>
                    <input id="nombre-unirse" type="text" class="entrada" maxlength="20" autocomplete="nickname" enterkeyhint="next" placeholder="¿Cómo te llamas?">
                </div>
                <div class="campo">
                    <label class="etiqueta" for="codigo">Código de la partida</label>
                    <input id="codigo" type="text" class="entrada codigo" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="000000" autocomplete="off" enterkeyhint="go">
                </div>
                <p class="nota">Pídele el código al anfitrión: le sale en su pantalla al crear la partida. También podéis escanear su QR con la cámara.</p>
            </div>
            <div class="acciones">
                <button id="unirse-btn" type="button" class="boton turquesa">Unirme</button>
            </div>
        </section>

        <!-- Entrada por enlace o QR: el código ya viene puesto -->
        <section id="enlace" class="pantalla" hidden>
            <div class="cuerpo">
                <div class="centrado">
                    <span class="pildora">Te han invitado a la partida</span>
                    <div id="codigo-enlace" class="codigo-grande"></div>
                    <div class="campo">
                        <label class="etiqueta" for="nombre-enlace">Tu nombre</label>
                        <input id="nombre-enlace" type="text" class="entrada" maxlength="20" autocomplete="nickname" enterkeyhint="go" placeholder="¿Cómo te llamas?">
                    </div>
                </div>
            </div>
            <div class="acciones">
                <div class="fila">
                    <button id="cancelar-enlace" type="button" class="boton fantasma ajustado">Cancelar</button>
                    <button id="enlace-btn" type="button" class="boton turquesa">Unirme</button>
                </div>
            </div>
        </section>

        <!-- Instrucciones -->
        <section id="instrucciones" class="pantalla" hidden>
            <div class="cuerpo">
                <div class="instrucciones">
                    <h3>🎯 El objetivo</h3>
                    <p>Todos reciben la misma palabra secreta menos uno: el <strong>intruso</strong>, que no la conoce. Los demás tienen que descubrir quién es, y el intruso tiene que pasar desapercibido.</p>

                    <h3>📱 Cada uno con su móvil</h3>
                    <ol>
                        <li>Una persona pulsa <strong>Crear partida</strong>, escribe su nombre y marca los temas. Será el anfitrión.</li>
                        <li>Le sale un código de 6 números y un QR. Los demás escanean el QR con la cámara del móvil, o pulsan <strong>Unirme a una partida</strong> y escriben el código.</li>
                        <li>Hacen falta al menos 3 jugadores, pero es más divertido a partir de 4.</li>
                    </ol>

                    <h3>🤝 Con un solo móvil</h3>
                    <p>Pulsad <strong>Jugar con un solo móvil</strong>, escribid vuestros nombres y marcad los temas. El móvil va pasando de mano en mano: cada uno mira su palabra a solas y, a la hora de votar, cada uno vota en secreto y lo pasa al siguiente.</p>

                    <h3>🃏 Tu palabra</h3>
                    <p>Toca tu tarjeta para ver la palabra. Se tapa sola a los 3 segundos, para que nadie la vea de reojo, y puedes volver a mirarla cuando quieras. El intruso ve «Eres el intruso».</p>

                    <h3>🗣️ Cada ronda</h3>
                    <ol>
                        <li>Empezando por quien diga la pantalla y siguiendo en círculo, cada uno dice una palabra o una frase corta relacionada con la palabra secreta, sin decirla.</li>
                        <li>El intruso escucha a los demás e improvisa algo que encaje.</li>
                        <li>Podéis dar una vuelta o varias antes de votar.</li>
                    </ol>
                    <p class="consejo">Ojo con las pistas: si son demasiado claras, el intruso adivinará la palabra; si son demasiado raras, sospecharán de ti.</p>

                    <h3>🗳️ La votación</h3>
                    <p>Cada uno vota a quien cree que es el intruso. Con varios móviles, el anfitrión abre la votación y se puede cambiar el voto hasta que se cierre. Cuando han votado todos, sale quién era el intruso y cuál era la palabra.</p>

                    <h3>⭐ Puntos</h3>
                    <ul>
                        <li>Si el más votado es el intruso (sin empate), quienes le votaron ganan <strong>1 punto</strong>.</li>
                        <li>Si no, el intruso gana <strong>2 puntos</strong>.</li>
                    </ul>
                    <p>Se juegan las rondas que queráis. Gana quien tenga más puntos al terminar la partida.</p>

                    <h3>🎬 Temas</h3>
                    <p>Antes de empezar se marcan los temas con los que jugar: general, películas, series, música… Si se marca solo uno, todas las palabras son de ese tema. Si se marcan varios, en cada ronda la palabra sale de uno de ellos al azar, con las mismas posibilidades para cada tema. Entre rondas se pueden cambiar.</p>

                    <h3>💡 Más cosas</h3>
                    <ul>
                        <li>Quien entra con una ronda empezada juega desde la siguiente.</li>
                        <li>Si se cierra el navegador, al volver a abrir la web sigues en tu partida.</li>
                        <li>El anfitrión puede quitar a quien se haya ido. Si se va el anfitrión, otro jugador pasa a serlo.</li>
                        <li>Las partidas que llevan mucho rato sin moverse se cierran solas.</li>
                    </ul>
                </div>
            </div>
        </section>

        <!-- Partida con varios móviles: se dibuja desde app.js según la fase -->
        <section id="partida" class="pantalla" hidden>
            <div id="partida-cuerpo" class="cuerpo"></div>
            <div id="partida-acciones" class="acciones"></div>
        </section>

        <!-- Partida con un solo móvil: también se dibuja desde app.js -->
        <section id="local" class="pantalla" hidden>
            <div id="local-cuerpo" class="cuerpo"></div>
            <div id="local-acciones" class="acciones"></div>
        </section>
    </main>
</div>

<div id="aviso" class="toast" role="alert" hidden></div>
<div id="capa" class="capa" hidden></div>

<script src="<?= e(conVersion('qr.js')) ?>"></script>
<script src="<?= e(conVersion('app.js')) ?>"></script>
</body>
</html>
