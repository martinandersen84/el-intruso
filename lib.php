<?php
// lib.php: funciones comunes a todas las páginas

// Listas de palabras: un archivo palabras/<id>.txt por lista, con una palabra por línea.
// La primera línea, «# Nombre», es el nombre del tema que se ve al crear la partida, y
// la segunda, «# Descripción», una explicación corta de lo que trae (es opcional).
define('DIR_PALABRAS', __DIR__ . '/palabras');
define('LISTA_GENERAL', 'general');

// Configuración: config.php (no va al repositorio). Ver config.example.php.
function config($clave, $porDefecto = '') {
    static $config = null;
    if ($config === null) {
        $config = [];
        $archivo = __DIR__ . '/config.php';
        if (file_exists($archivo)) {
            $leido = include $archivo;
            if (is_array($leido)) $config = $leido;
        }
    }
    return array_key_exists($clave, $config) ? $config[$clave] : $porDefecto;
}

// Texto en minúsculas, para comparar sin distinguir mayúsculas
function minusculas($texto) {
    return function_exists('mb_strtolower') ? mb_strtolower($texto, 'UTF-8') : strtolower($texto);
}

// Limpiar una lista de palabras: quitar espacios (también los de no separación),
// líneas vacías, comentarios (líneas que empiezan por #) y repetidas (sin distinguir
// mayúsculas), y ordenar alfabéticamente
function limpiarPalabras($contenido) {
    $palabras = [];
    $contenido = (string) $contenido;
    // Sustituir bytes que no sean UTF-8 válido para que las expresiones /u no fallen
    if (function_exists('mb_convert_encoding')) $contenido = mb_convert_encoding($contenido, 'UTF-8', 'UTF-8');
    foreach (preg_split('/\R/u', $contenido) ?: [] as $linea) {
        $palabra = preg_replace('/^[\s\x{00A0}\x{FEFF}]+|[\s\x{00A0}\x{FEFF}]+$/u', '', $linea);
        if ($palabra === '' || $palabra === null || $palabra[0] === '#') continue;
        $clave = minusculas($palabra);
        if (!isset($palabras[$clave])) $palabras[$clave] = $palabra;
    }
    $palabras = array_values($palabras);
    sort($palabras, SORT_STRING | SORT_FLAG_CASE);
    return $palabras;
}

// Ruta del archivo de una lista, o null si no existe
function archivoLista($id) {
    if (!is_string($id) || !preg_match('/^[a-z0-9_-]{1,40}$/', $id)) return null;
    $ruta = DIR_PALABRAS . '/' . $id . '.txt';
    return is_file($ruta) ? $ruta : null;
}

// Nombre y descripción de una lista: sus dos primeras líneas, «# Nombre» y «# Descripción»
function cabeceraLista($id) {
    $cabecera = ['nombre' => ucfirst((string) $id), 'descripcion' => ''];
    $ruta = archivoLista($id);
    $f = $ruta ? @fopen($ruta, 'r') : false;
    if (!$f) return $cabecera;
    $primera = trim(preg_replace('/^\xEF\xBB\xBF/', '', (string) fgets($f)));
    $segunda = trim((string) fgets($f));
    fclose($f);
    if ($primera === '' || $primera[0] !== '#') return $cabecera;
    if (trim(substr($primera, 1)) !== '') $cabecera['nombre'] = trim(substr($primera, 1));
    if ($segunda !== '' && $segunda[0] === '#') $cabecera['descripcion'] = trim(substr($segunda, 1));
    return $cabecera;
}

function nombreLista($id) {
    return cabeceraLista($id)['nombre'];
}

// Todas las listas, [id => nombre]: la general primero y las demás por nombre
function listasDePalabras() {
    $listas = [];
    foreach (glob(DIR_PALABRAS . '/*.txt') ?: [] as $ruta) {
        $id = basename($ruta, '.txt');
        if (archivoLista($id)) $listas[$id] = nombreLista($id);
    }
    $general = isset($listas[LISTA_GENERAL]) ? [LISTA_GENERAL => $listas[LISTA_GENERAL]] : [];
    unset($listas[LISTA_GENERAL]);
    asort($listas, SORT_STRING | SORT_FLAG_CASE);
    return $general + $listas;
}

// Leer las palabras de una lista
function cargarPalabras($id = LISTA_GENERAL) {
    $ruta = archivoLista($id);
    return $ruta ? limpiarPalabras(file_get_contents($ruta)) : [];
}

// Guardar las palabras de una lista, conservando su nombre y su descripción
function guardarPalabras($contenido, $id = LISTA_GENERAL) {
    $ruta = archivoLista($id);
    if (!$ruta) return false;
    $cabecera = cabeceraLista($id);
    $texto = '# ' . $cabecera['nombre'] . "\n"
        . ($cabecera['descripcion'] !== '' ? '# ' . $cabecera['descripcion'] . "\n" : '')
        . implode("\n", limpiarPalabras($contenido)) . "\n";
    return file_put_contents($ruta, $texto, LOCK_EX) !== false;
}

// Ruta de un archivo de la web con su versión (la fecha en que cambió): así, al subir
// una versión nueva, ni el navegador ni Cloudflare sirven la copia vieja que guardaban
function conVersion($archivo) {
    $fecha = @filemtime(__DIR__ . '/' . $archivo);
    return $archivo . ($fecha ? '?v=' . $fecha : '');
}

// Escapar texto para HTML
function e($texto) {
    return htmlspecialchars((string) $texto, ENT_QUOTES, 'UTF-8');
}

// Lista de palabras como JSON seguro dentro de un <script>
function palabrasJson($palabras) {
    return json_encode(array_values($palabras), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
}
