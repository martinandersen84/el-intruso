<?php
// editar.php: editor de las listas de palabras, protegido con contraseña
require __DIR__ . '/lib.php';

$clave_editor = (string) config('clave_editor', '');
$editor_activo = $clave_editor !== '';

$listas = listasDePalabras();
$lista = (string) ($_POST['lista'] ?? $_GET['lista'] ?? LISTA_GENERAL);
if (!isset($listas[$lista])) $lista = $listas ? (string) key($listas) : LISTA_GENERAL;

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
    } elseif (!guardarPalabras($_POST['nuevas_palabras'], $lista)) {
        $error = 'No se ha podido guardar: revisa los permisos de la carpeta palabras.';
    } else {
        // Volver a cargar con GET para que recargar la página no reenvíe el formulario
        header('Location: ' . strtok($_SERVER['REQUEST_URI'], '?') . '?lista=' . rawurlencode($lista) . '&guardado=1', true, 303);
        exit;
    }
    // Si hubo un error, conservar lo que se había escrito
    $texto = (string) $_POST['nuevas_palabras'];
}

$palabras = cargarPalabras($lista);
if ($texto === null) $texto = implode("\n", $palabras);
?>
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>El Intruso · Editar palabras</title>
    <link rel="stylesheet" href="<?= e(conVersion('estilos.css')) ?>">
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
            <div class="aviso aviso-error">Para editar, pon la contraseña en config.php (mira config.example.php).</div>
        <?php endif; ?>
        <?php if (!$listas): ?>
            <div class="aviso aviso-error">No hay listas: falta la carpeta palabras con sus archivos .txt.</div>
        <?php else: ?>
            <form method="get">
                <label class="campo" for="lista">Lista</label>
                <select id="lista" name="lista" class="textInput" onchange="this.form.submit()">
                    <?php foreach ($listas as $id => $nombre): ?>
                        <option value="<?= e($id) ?>"<?= $id === $lista ? ' selected' : '' ?>><?= e($nombre) ?></option>
                    <?php endforeach; ?>
                </select>
                <noscript><button type="submit" class="btn btn-gray">Ver esta lista</button></noscript>
            </form>
            <p class="suave centro"><?= count($palabras) ?> palabras. Una por línea; al guardar se quitan las repetidas y se ordenan.</p>
            <form method="post">
                <input type="hidden" name="lista" value="<?= e($lista) ?>">
                <textarea class="palabras" name="nuevas_palabras"><?= e($texto) ?></textarea>
                <input type="password" name="clave" class="textInput" style="margin-top: 10px" placeholder="Contraseña" autocomplete="current-password" required>
                <div class="btn-container">
                    <button type="submit" class="btn btn-main"<?= $editor_activo ? '' : ' disabled' ?>>Guardar</button>
                    <a href="./" class="btn btn-gray">Volver</a>
                </div>
            </form>
            <p class="suave">Para añadir un tema nuevo, sube a la carpeta <code>palabras</code> un archivo <code>.txt</code> cuya primera línea sea <code># Nombre del tema</code>.</p>
        <?php endif; ?>
    </div>
</body>
</html>
