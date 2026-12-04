<?php
// intruso.php
$archivo_palabras = __DIR__ . '/palabras.txt';
$archivo_config = __DIR__ . '/config.php';

// La contraseña del editor de palabras vive en config.php (no va al repositorio).
// Sin config.php, o con la contraseña vacía, el editor queda desactivado.
$clave_editor = '';
if (file_exists($archivo_config)) {
    $config = include $archivo_config;
    if (is_array($config) && isset($config['clave_editor'])) {
        $clave_editor = (string) $config['clave_editor'];
    }
}
$editor_activo = $clave_editor !== '';

// Limpiar una lista de palabras: quitar espacios (también los de no separación),
// líneas vacías y repetidas (sin distinguir mayúsculas), y ordenar alfabéticamente
function limpiarPalabras($contenido) {
    $palabras = [];
    foreach (preg_split('/\R/u', (string) $contenido) as $linea) {
        $palabra = preg_replace('/^[\s\x{00A0}]+|[\s\x{00A0}]+$/u', '', $linea);
        if ($palabra === '' || $palabra === null) continue;
        $clave = function_exists('mb_strtolower') ? mb_strtolower($palabra, 'UTF-8') : strtolower($palabra);
        if (!isset($palabras[$clave])) $palabras[$clave] = $palabra;
    }
    $palabras = array_values($palabras);
    sort($palabras, SORT_STRING | SORT_FLAG_CASE);
    return $palabras;
}

// Leer las palabras desde el archivo
function cargarPalabras($archivo) {
    if (!file_exists($archivo)) {
        die("El archivo no existe.");
    }
    return limpiarPalabras(file_get_contents($archivo));
}

// Guardar las palabras en el archivo
function guardarPalabras($archivo, $contenido) {
    file_put_contents($archivo, implode("\n", limpiarPalabras($contenido)) . "\n", LOCK_EX);
}

// Manejar la solicitud de guardado de palabras
$error_editor = '';
$texto_editor = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['nuevas_palabras'])) {
    $clave_enviada = isset($_POST['clave']) ? (string) $_POST['clave'] : '';
    if (!$editor_activo) {
        $error_editor = 'El editor está desactivado: falta la contraseña en config.php.';
    } elseif (!hash_equals($clave_editor, $clave_enviada)) {
        $error_editor = 'Contraseña incorrecta.';
    } elseif (count(limpiarPalabras($_POST['nuevas_palabras'])) < 1) {
        $error_editor = 'La lista no puede quedar vacía.';
    } else {
        guardarPalabras($archivo_palabras, $_POST['nuevas_palabras']);
        // Volver a cargar con GET para que recargar la página no reenvíe el formulario
        header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?') . '?guardado=1', true, 303);
        exit;
    }
    // Si hubo un error, conservar lo que se había escrito
    $texto_editor = (string) $_POST['nuevas_palabras'];
}

$palabras = cargarPalabras($archivo_palabras);
if ($texto_editor === null) $texto_editor = implode("\n", $palabras);
$guardado = isset($_GET['guardado']);

function e($texto) {
    return htmlspecialchars($texto, ENT_QUOTES, 'UTF-8');
}
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>El Intruso</title>
    <style>
        body { font-family: Arial, sans-serif; display: flex; flex-direction: column; align-items: center; padding: 20px; }
        .container { display: flex; flex-direction: column; align-items: center; width: 200px; }
        .textInput {
            padding: 6px 12px;
            margin-bottom: 3px;
            width: 200px;
            font-size: 16px;
            font-weight: 400;
            line-height: 1.5;
            color: #212529;
            background-color: #fff;
            background-clip: padding-box;
            border: 1px solid #ced4da;
            appearance: none;
            border-radius: 4px;
            transition: border-color .15s ease-in-out, box-shadow .15s ease-in-out;
        }
        .textInput:focus {
            color: #212529;
            background-color: #fff;
            border-color: #86b7fe;
            outline: 0;
            box-shadow: 0 0 0 0.25rem rgb(13 110 253 / 25%);
        }
        .btn {
            display: block;
            padding: 5px;
            margin-bottom: 5px;
            width: 100%;
            outline: 0;
            cursor: pointer;
            border-radius: 8px;
            box-shadow: 0 2px 5px 0 rgb(213 217 217 / 50%);
            color: white;
            border: 1px solid;
            font-size: 16px;
            text-align: center;
            font-weight: bold;
        }
        .btn-main { background: rgb(255, 216, 20); border: 1px solid rgb(252, 210, 0); color: rgb(15, 17, 17); }
        .btn-green { background: rgb(216 78 196); border: 1px solid rgb(165 43 147); color: rgb(255 255 255); }
        .btn-red { background: rgb(255 135 100); border: 1px solid rgb(209 105 75); color: rgb(255 255 255); }
        .btn-gray { background: rgb(255, 255, 255); border: 1px solid rgb(213, 217, 217); color: rgb(15, 17, 17); }
        #playerButtons { margin-bottom: 20px; }
        .countdown { padding: 10px; font-size: 24px; text-align: center; border: 1px solid red; border-radius: 8px; color: red; font-weight: bold; }
        .hidden { display: none; }
        .aviso { padding: 8px; margin-bottom: 10px; border-radius: 8px; text-align: center; font-size: 15px; }
        .aviso-error { color: rgb(160 30 30); background: rgb(255 235 235); border: 1px solid rgb(230 150 150); }
        .aviso-ok { color: rgb(20 100 40); background: rgb(230 248 235); border: 1px solid rgb(140 210 160); }
        #wordEditor { display: none; margin-top: 20px; }
        #wordEditor textarea { width: 100%; height: 200px; padding: 10px; font-size: 16px; box-sizing: border-box; }
        #wordEditor .textInput { width: 100%; box-sizing: border-box; margin-top: 10px; }
        #wordEditor .btn-container { display: flex; gap: 10px; margin-top: 10px; }

        /* Estilos específicos para dispositivos móviles */
        @media (max-width: 600px) {
            body {
                font-size: 18px; /* Aumenta el tamaño base de fuente en móviles */
            }

            .textInput {
                padding: 10px 16px;
                font-size: 18px; /* Aumenta el tamaño del texto en los campos de entrada */
            }

            .btn {
                padding: 12px;
                font-size: 18px; /* Aumenta el tamaño de los botones */
            }

            .countdown {
                font-size: 28px; /* Aumenta el tamaño del contador */
            }
        }
    </style>
</head>
<body>
    <h1>El Intruso</h1>
    <div class="container">
        <!-- Pantalla de inicio -->
        <div id="startScreen">
            <?php if ($guardado): ?>
                <div class="aviso aviso-ok">Palabras guardadas.</div>
            <?php endif; ?>
            <h2>Jugadores:</h2>
            <form id="nameForm">
                <!-- Se añaden campos al escribir, hasta 16 jugadores -->
                <input type="text" class="textInput" name="player[]" maxlength="20" placeholder="Jugador 1" oninput="handleInput(this)">
                <button type="button" onclick="startGame()" class="btn btn-main" style="margin: 6px 0px;">Jugar</button>
                <button type="button" onclick="clearNames()" class="btn btn-gray" style="margin: 6px 0px;">Limpiar nombres</button>
                <button type="button" onclick="mostrarEditorPalabras()" class="btn btn-gray">Editar Palabras</button>
            </form>
        </div>

        <!-- Pantalla de juego -->
        <div id="gameScreen" class="hidden">
            <h2>Selecciona un jugador:</h2>
            <div id="playerButtons"></div>
            <button type="button" onclick="newRound()" class="btn btn-main">Nueva ronda</button>
            <button type="button" onclick="newGame()" class="btn btn-gray">Nueva partida</button>
            <button type="button" onclick="revelarEmbustero()" class="btn btn-red">Revelar intruso</button>
            <div id="countdown" class="countdown hidden">3</div>
        </div>

        <!-- Editor de palabras -->
        <div id="wordEditor">
            <h2>Editar Palabras</h2>
            <?php if ($error_editor !== ''): ?>
                <div class="aviso aviso-error"><?= e($error_editor) ?></div>
            <?php endif; ?>
            <?php if (!$editor_activo): ?>
                <div class="aviso aviso-error">Para editar, crea config.php con la contraseña (mira config.example.php).</div>
            <?php endif; ?>
            <form method="post">
                <textarea name="nuevas_palabras"><?= e($texto_editor) ?></textarea>
                <input type="password" name="clave" class="textInput" placeholder="Contraseña" autocomplete="current-password" required>
                <div class="btn-container">
                    <button type="submit" class="btn btn-main"<?= $editor_activo ? '' : ' disabled' ?>>Guardar</button>
                    <button type="button" onclick="ocultarEditorPalabras()" class="btn btn-gray">Cancelar</button>
                </div>
            </form>
        </div>
    </div>

    <script>
        let players = [];
        const words = <?= json_encode($palabras, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) ?>;
        let chosenWord = "";
        let intruder = "";
        let buttonsDisabled = false;

        function handleInput(input) {
            const form = document.getElementById("nameForm");
            const inputs = form.querySelectorAll('input[name="player[]"]');

            // Si el campo tiene algún texto, añadimos un nuevo campo
            if (input.value.trim() !== "" && inputs[inputs.length - 1] === input && inputs.length < 16) {
                const newInput = document.createElement("input");
                newInput.type = "text";
                newInput.className = "textInput";
                newInput.name = "player[]";
                newInput.maxLength = 20;
                newInput.placeholder = `Jugador ${inputs.length + 1}`;
                newInput.oninput = () => handleInput(newInput);
                form.insertBefore(newInput, form.querySelector(".btn-main"));
            }

            // Si el campo está vacío y no es el primer campo, eliminamos el último campo
            if (input.value.trim() === "" && inputs.length > 1 && input === inputs[inputs.length - 2]) {
                form.removeChild(inputs[inputs.length - 1]);
            }
        }

        function startGame() {
            const inputs = document.querySelectorAll('input[name="player[]"]');
            players = Array.from(inputs).map(input => input.value.trim()).filter(name => name);
            if (players.length < 3 || players.length > 16) {
                alert("Debes ingresar entre 3 y 16 nombres.");
                return;
            }
            if (words.length === 0) {
                alert("No hay palabras. Añade alguna en «Editar Palabras».");
                return;
            }
            document.getElementById("startScreen").classList.add("hidden");
            document.getElementById("gameScreen").classList.remove("hidden");
            newRound();
        }

        function clearNames() {
            const inputs = document.querySelectorAll('input[name="player[]"]');
            inputs.forEach(input => input.value = "");
        }

        function newRound() {
            document.getElementById("playerButtons").innerHTML = "";
            chosenWord = words[Math.floor(Math.random() * words.length)]; // Palabra común
            intruder = players[Math.floor(Math.random() * players.length)]; // Elegir intruso

            players.forEach(name => {
                const button = document.createElement("button");
                button.textContent = name;
                button.classList.add("btn", "btn-green");
                button.style.display = "block"; // Asegurarse de que cada botón sea visible
                button.onclick = () => revealWord(button, name);
                document.getElementById("playerButtons").appendChild(button);
            });

            document.getElementById("countdown").classList.add("hidden");
            document.getElementById("countdown").textContent = "3";
        }

        function revealWord(button, name) {
            if (buttonsDisabled) return;

            button.classList.remove("btn-green");
            button.classList.add("btn-red");
            button.textContent = 3;

            let wordToShow = (name === intruder) ? "Intruso" : chosenWord;
            let countdown = 2;

            buttonsDisabled = true; // Deshabilitar todos los botones
            toggleButtons(true);

            const countdownInterval = setInterval(() => {
                button.textContent = countdown;
                countdown--;
                if (countdown < 0) {
                    clearInterval(countdownInterval);
                    button.textContent = wordToShow;
                    setTimeout(() => {
                        button.style.display = "none"; // Hacer el botón invisible
                        buttonsDisabled = false; // Habilitar los botones nuevamente
                        toggleButtons(false);
                    }, 2000); // tiempo que muestra la palabra
                }
            }, 1000);
        }

        function revelarEmbustero() {
            // Mostrar el nombre del intruso en el recuadro de "countdown"
            document.getElementById("countdown").classList.remove("hidden");
            document.getElementById("countdown").textContent = intruder;
        }

        function toggleButtons(disable) {
            const buttons = document.querySelectorAll("#playerButtons button");
            buttons.forEach(button => button.disabled = disable);
        }

        function newGame() {
            document.getElementById("gameScreen").classList.add("hidden");
            document.getElementById("startScreen").classList.remove("hidden");
            document.getElementById("countdown").classList.add("hidden");
            players = []; // Reiniciar solo el array de jugadores para empezar una nueva partida, sin borrar los nombres
        }

        function mostrarEditorPalabras() {
            document.getElementById("startScreen").style.display = "none";
            document.getElementById("wordEditor").style.display = "block";
        }

        function ocultarEditorPalabras() {
            document.getElementById("wordEditor").style.display = "none";
            document.getElementById("startScreen").style.display = "block";
        }

        <?php if ($error_editor !== ''): ?>
        // Tras un error al guardar, volver a abrir el editor
        mostrarEditorPalabras();
        <?php endif; ?>
    </script>
</body>
</html>
