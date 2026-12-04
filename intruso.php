<!-- intruso.php -->
<?php
$archivo_palabras = 'palabras.txt';
$palabras = cargarPalabras($archivo_palabras);

// Leer las palabras desde el archivo
function cargarPalabras($archivo) {
    if (!file_exists($archivo)) {
        die("El archivo no existe.");
    }

    $contenido = file_get_contents($archivo);
    // Separar las palabras por saltos de línea
    return preg_split('/[\r\n]+/', trim($contenido));
}

// Guardar las palabras en el archivo
function guardarPalabras($archivo, $contenido) {
    // Dividir las palabras por líneas y eliminarlas en blanco
    $palabras = array_filter(preg_split('/[\r\n]+/', trim($contenido)));

    // Ordenar alfabéticamente
    sort($palabras, SORT_STRING | SORT_FLAG_CASE);

    // Guardar en el archivo
    file_put_contents($archivo, implode("\n", $palabras));
}

// Manejar la solicitud de guardado de palabras
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['nuevas_palabras'])) {
    $nuevas_palabras = trim($_POST['nuevas_palabras']);
    guardarPalabras($archivo_palabras, $nuevas_palabras);
    // Recargar las palabras actualizadas
    $palabras = cargarPalabras($archivo_palabras);
}
?>

<!DOCTYPE html>
<html lang="es">
<head><meta charset="utf-8">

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
			transition: border-color .15s ease-in-out,box-shadow .15s ease-in-out;
			:focus{
				color: #212529;
				background-color: #fff;
				border-color: #86b7fe;
				outline: 0;
				box-shadow: 0 0 0 0.25rem rgb(13 110 253 / 25%);
			}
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
        .btn-main { background: rgb(255, 216, 20); border: 1px solid rgb(252, 210, 0); rgb(15, 17, 17); }
		.btn-green { background: rgb(216 78 196);; border: 1px solid rgb(165 43 147); rgb(15, 17, 17); }
		.btn-red { background: rgb(255 135 100); border: 1px solid rgb(209 105 75); color: rgb(255 255 255); }
        .btn-gray { background: rgb(255, 255, 255); border: 1px solid rgb(213, 217, 217); color: rgb(15, 17, 17); }
		#playerButtons {margin-bottom: 20px;}
        .countdown { padding: 10px; font-size: 24px; text-align: center; border: 1px solid red; border-radius: 8px; color: red; font-weight: bold; }
        .hidden { display: none; }
		#wordEditor { display: none; margin-top: 20px; }
        #wordEditor textarea { width: 100%; height: 200px; padding: 10px; font-size: 16px; }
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
            <h2>Jugadores:</h2>
            <form id="nameForm">
                <!-- Generar 16 campos de texto para los nombres de los jugadores -->
                    <input type="text" class="textInput" name="player[]" maxlength="20" placeholder="Jugador 1" oninput="handleInput(this)"><br>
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
			<form method="post">
				<textarea name="nuevas_palabras"><?php echo implode("\n", $palabras); ?></textarea>
				<div class="btn-container">
					<button type="submit" class="btn btn-main">Guardar</button>
					<button type="button" onclick="ocultarEditorPalabras()" class="btn btn-gray">Cancelar</button>
				</div>
			</form>
		</div>
    </div>

    <script>
        let players = [];
        const words = <?php echo json_encode($palabras); ?>;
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
            chosenWord = words[Math.floor(Math.random() * (words.length - 1))]; // Palabra común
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

            //document.getElementById("countdown").classList.remove("hidden");

            const countdownInterval = setInterval(() => {
                //document.getElementById("countdown").textContent = countdown;
				button.textContent = countdown;
                countdown--;
                if (countdown < 0) {
                    clearInterval(countdownInterval);
					button.textContent = wordToShow;
                    //document.getElementById("countdown").textContent = wordToShow;
                    setTimeout(() => {
                        document.getElementById("countdown").classList.add("hidden");
                        document.getElementById("countdown").textContent = "3";
						button.style.display = "none"; // Hacer el botón invisible
                        buttonsDisabled = false; // Habilitar los botones nuevamente
                        toggleButtons(false);
                    }, 2000);	//tiempo que muestra la palabra
                }
            }, 1000);
        }

		function revelarEmbustero() {
			// Mostrar el nombre del embustero en el recuadro de "countdown"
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
            document.getElementById("countdown").textContent = "ATENCIÓN";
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
    </script>
</body>
</html>
