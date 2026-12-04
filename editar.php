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
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
    <meta name="theme-color" content="#1a1240">
    <meta name="robots" content="noindex">
    <title>El Intruso · Editar palabras</title>
    <link rel="icon" type="image/svg+xml" href="<?= e(conVersion('favicon.svg')) ?>">
    <link rel="stylesheet" href="<?= e(conVersion('estilos.css')) ?>">
</head>
<body>
<div class="app pagina">
    <header class="cabecera">
        <a href="./" class="cab-boton"><span class="flecha" aria-hidden="true">‹</span> Volver</a>
        <div class="cab-titulo">Editar palabras</div>
    </header>
    <main class="cuerpo-pagina">
        <?php if (isset($_GET['guardado'])): ?>
            <p class="nota-ok">Palabras guardadas (<?= count($palabras) ?>).</p>
        <?php endif; ?>
        <?php if ($error !== ''): ?>
            <p class="nota-error"><?= e($error) ?></p>
        <?php endif; ?>
        <?php if (!$editor_activo): ?>
            <p class="nota-error">Para editar, pon la contraseña en config.php (mira config.example.php).</p>
        <?php endif; ?>
        <?php if (!$listas): ?>
            <p class="nota-error">No hay listas: falta la carpeta palabras con sus archivos .txt.</p>
        <?php else: ?>
            <form method="get">
                <label class="etiqueta" for="lista">Tema</label>
                <select id="lista" name="lista" class="entrada" onchange="this.form.submit()">
                    <?php foreach ($listas as $id => $nombre): ?>
                        <option value="<?= e($id) ?>"<?= $id === $lista ? ' selected' : '' ?>><?= e($nombre) ?></option>
                    <?php endforeach; ?>
                </select>
                <noscript><button type="submit" class="boton fantasma peque">Ver este tema</button></noscript>
            </form>
            <p class="nota"><?= count($palabras) ?> palabras. Una por línea; al guardar se quitan las repetidas y se ordenan.</p>
            <form method="post">
                <input type="hidden" name="lista" value="<?= e($lista) ?>">
                <textarea class="entrada" name="nuevas_palabras" aria-label="Palabras, una por línea"><?= e($texto) ?></textarea>
                <input type="password" name="clave" class="entrada" placeholder="Contraseña" autocomplete="current-password" aria-label="Contraseña" required>
                <button type="submit" class="boton"<?= $editor_activo ? '' : ' disabled' ?>>Guardar</button>
            </form>
            <p class="nota">Para añadir un tema nuevo, sube a la carpeta <code>palabras</code> un archivo <code>.txt</code> cuya primera línea sea <code># Nombre del tema</code> y la segunda, <code># Una descripción corta</code>.</p>
        <?php endif; ?>
    </main>
</div>
</body>
</html>
