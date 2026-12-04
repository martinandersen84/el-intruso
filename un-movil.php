<?php
// un-movil.php: el juego original, pasando un solo móvil de mano en mano
require __DIR__ . '/lib.php';
$palabras = cargarPalabras();
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>El Intruso · Un solo móvil</title>
    <link rel="stylesheet" href="<?= e(conVersion('estilos.css')) ?>">
</head>
<body>
    <h1>El Intruso</h1>
    <div class="container">
        <!-- Pantalla de inicio -->
        <div id="startScreen">
            <p class="suave centro">Un solo móvil que pasa de mano en mano.</p>
            <h2>Jugadores:</h2>
            <form id="nameForm" onsubmit="return false">
                <!-- Se añaden campos al escribir, hasta 16 jugadores -->
                <input type="text" class="textInput" name="player[]" maxlength="20" placeholder="Jugador 1" oninput="handleInput(this)">
                <button type="button" onclick="startGame()" class="btn btn-main">Jugar</button>
                <button type="button" onclick="clearNames()" class="btn btn-gray">Limpiar nombres</button>
            </form>
            <div class="enlaces">
                <a href="./">Jugar cada uno con su móvil</a>
                <a href="editar.php">Editar palabras</a>
            </div>
        </div>

        <!-- Pantalla de juego -->
        <div id="gameScreen" class="hidden">
            <h2>Selecciona un jugador:</h2>
            <div id="playerButtons"></div>
            <button type="button" onclick="newRound()" class="btn btn-main">Nueva ronda</button>
            <button type="button" onclick="newGame()" class="btn btn-gray">Nueva partida</button>
            <button type="button" onclick="revelarEmbustero()" class="btn btn-red">Revelar intruso</button>
            <div id="countdown" class="countdown hidden"></div>
        </div>
    </div>

    <script>
        let players = [];
        const words = <?= palabrasJson($palabras) ?>;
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
                alert("No hay palabras. Añade alguna en «Editar palabras».");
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
                button.onclick = () => revealWord(button, name);
                document.getElementById("playerButtons").appendChild(button);
            });

            document.getElementById("countdown").classList.add("hidden");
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
            // Mostrar el nombre del intruso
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
            players = []; // Reiniciar solo el array de jugadores, sin borrar los nombres
        }
    </script>
</body>
</html>
