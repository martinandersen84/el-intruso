<?php
// lib.php: funciones comunes a todas las páginas

define('ARCHIVO_PALABRAS', __DIR__ . '/palabras.txt');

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

// Limpiar una lista de palabras: quitar espacios (también los de no separación),
// líneas vacías y repetidas (sin distinguir mayúsculas), y ordenar alfabéticamente
function limpiarPalabras($contenido) {
    $palabras = [];
    $contenido = (string) $contenido;
    // Sustituir bytes que no sean UTF-8 válido para que las expresiones /u no fallen
    if (function_exists('mb_convert_encoding')) $contenido = mb_convert_encoding($contenido, 'UTF-8', 'UTF-8');
    foreach (preg_split('/\R/u', $contenido) ?: [] as $linea) {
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
function cargarPalabras() {
    if (!file_exists(ARCHIVO_PALABRAS)) return [];
    return limpiarPalabras(file_get_contents(ARCHIVO_PALABRAS));
}

// Guardar las palabras en el archivo
function guardarPalabras($contenido) {
    return file_put_contents(ARCHIVO_PALABRAS, implode("\n", limpiarPalabras($contenido)) . "\n", LOCK_EX) !== false;
}

// Escapar texto para HTML
function e($texto) {
    return htmlspecialchars((string) $texto, ENT_QUOTES, 'UTF-8');
}

// Lista de palabras como JSON seguro dentro de un <script>
function palabrasJson($palabras) {
    return json_encode(array_values($palabras), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
}
