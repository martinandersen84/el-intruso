<?php
// editar.php: editor de la lista de palabras, protegido con contraseña
require __DIR__ . '/lib.php';

$clave_editor = (string) config('clave_editor', '');
$editor_activo = $clave_editor !== '';

$error = '';
$texto = null;
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['nuevas_palabras'])) {
    $clave_enviada = isset($_POST['clave']) ? (string) $_POST['clave'] : '';
    if (!$editor_activo) {
        $error = 'El editor está desactivado: falta la contraseña en config.php.';
    } elseif (!hash_equals($clave_editor, $clave_enviada)) {
        $error = 'Contraseña incorrecta.';
    } elseif (count(limpiarPalabras($_POST['nuevas_palabras'])) < 1) {
        $error = 'La lista no puede quedar vacía.';
    } elseif (!guardarPalabras($_POST['nuevas_palabras'])) {
        $error = 'No se ha podido guardar: revisa los permisos de palabras.txt.';
    } else {
        // Volver a cargar con GET para que recargar la página no reenvíe el formulario
        header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?') . '?guardado=1', true, 303);
        exit;
    }
    // Si hubo un error, conservar lo que se había escrito
    $texto = (string) $_POST['nuevas_palabras'];
}

$palabras = cargarPalabras();
if ($texto === null) $texto = implode("\n", $palabras);
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>El Intruso · Editar palabras</title>
    <link rel="stylesheet" href="estilos.css">
</head>
<body>
    <h1>El Intruso</h1>
    <div class="container">
        <h2>Editar palabras</h2>
        <?php if (isset($_GET['guardado'])): ?>
            <div class="aviso aviso-ok">Palabras guardadas (<?= count($palabras) ?>).</div>
        <?php endif; ?>
        <?php if ($error !== ''): ?>
            <div class="aviso aviso-error"><?= e($error) ?></div>
        <?php endif; ?>
        <?php if (!$editor_activo): ?>
            <div class="aviso aviso-error">Para editar, crea config.php con la contraseña (mira config.example.php).</div>
        <?php endif; ?>
        <p class="suave centro">Una palabra por línea. Al guardar se quitan las repetidas y se ordenan.</p>
        <form method="post">
            <textarea class="palabras" name="nuevas_palabras"><?= e($texto) ?></textarea>
            <input type="password" name="clave" class="textInput" style="margin-top: 10px" placeholder="Contraseña" autocomplete="current-password" required>
            <div class="btn-container">
                <button type="submit" class="btn btn-main"<?= $editor_activo ? '' : ' disabled' ?>>Guardar</button>
                <a href="./" class="btn btn-gray">Volver</a>
            </div>
        </form>
    </div>
</body>
</html>
