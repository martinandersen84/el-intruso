<?php
// Copia este archivo como config.php (junto a index.html) y ajusta los valores.
// config.php no se sube al repositorio.
return [
    // Contraseña para editar las palabras. Vacía = editor desactivado.
    'clave_editor' => '',

    // Minutos sin cambios tras los que una partida se cierra y se borra su archivo.
    'minutos_inactividad' => 120,

    // En una partida con tema, de cada 100 palabras cuántas salen del tema (el resto, de la general).
    'porcentaje_tema' => 70,

    // Carpeta donde se guardan las partidas (debe poder escribir PHP).
    // Por defecto, la carpeta "partidas" junto a api.php.
    // 'dir_partidas' => __DIR__ . '/partidas',
];
