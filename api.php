<?php
// api.php: partidas con varios móviles, guardadas como archivos JSON (sin base de datos).
//
// Cada partida es un archivo partidas/<código>-<aleatorio>.json. Los móviles piden el
// estado cada poco tiempo y envían sus acciones aquí, siempre por POST con un JSON:
//   { "accion": "...", "codigo": "1234", "token": "...", ... }
// Las partidas sin cambios durante un rato (minutos_inactividad) se borran solas.

require __DIR__ . '/lib.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const MIN_JUGADORES = 3;
const MAX_JUGADORES = 16;
const LARGO_NOMBRE = 20;

define('DIR_PARTIDAS', rtrim((string) config('dir_partidas', __DIR__ . '/partidas'), '/\\'));
define('MINUTOS_INACTIVIDAD', max(5, (int) config('minutos_inactividad', 120)));

function responder($datos, $estado = 200) {
    http_response_code($estado);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function fallo($mensaje, $estado = 400) {
    responder(['error' => $mensaje], $estado);
}

// ---------------------------------------------------------------------------
// Archivos de partidas

// Crea la carpeta de partidas y la protege para que no se pueda leer por web
function prepararCarpeta() {
    if (!is_dir(DIR_PARTIDAS) && !@mkdir(DIR_PARTIDAS, 0755, true)) {
        fallo('No se puede crear la carpeta de partidas. Revisa los permisos.', 500);
    }
    $htaccess = DIR_PARTIDAS . '/.htaccess';
    if (!file_exists($htaccess)) {
        @file_put_contents($htaccess, "# Las partidas no se sirven por web\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
    }
}

// Borra las partidas que llevan más de MINUTOS_INACTIVIDAD sin cambios.
// Se revisa como mucho una vez por minuto, aprovechando cualquier petición.
function limpiarPartidas() {
    $marca = DIR_PARTIDAS . '/.ultima-limpieza';
    if (file_exists($marca) && filemtime($marca) > time() - 60) return;
    @touch($marca);
    $limite = time() - MINUTOS_INACTIVIDAD * 60;
    foreach (glob(DIR_PARTIDAS . '/*.json') ?: [] as $archivo) {
        if (@filemtime($archivo) < $limite) @unlink($archivo);
    }
}

function archivoDePartida($codigo) {
    if (!preg_match('/^\d{4}$/', (string) $codigo)) fallo('El código son 4 números.');
    $archivos = glob(DIR_PARTIDAS . '/' . $codigo . '-*.json');
    if (!$archivos) fallo('No hay ninguna partida con ese código. Puede que se cerrara por inactividad.', 404);
    return $archivos[0];
}

// Abre la partida bloqueando el archivo, llama a $cambiar($p) y guarda si ha cambiado.
// Si la función deja $p['borrar'] = true, se borra el archivo.
function conPartida($codigo, callable $cambiar, $escribir = true) {
    $ruta = archivoDePartida($codigo);
    $f = @fopen($ruta, $escribir ? 'r+' : 'r');
    if (!$f) fallo('No hay ninguna partida con ese código. Puede que se cerrara por inactividad.', 404);
    flock($f, $escribir ? LOCK_EX : LOCK_SH);
    $p = json_decode(stream_get_contents($f), true);
    if (!is_array($p)) {
        flock($f, LOCK_UN);
        fclose($f);
        fallo('La partida está dañada.', 500);
    }
    $antes = $p;
    $resultado = $cambiar($p);
    if ($escribir && !empty($p['borrar'])) {
        flock($f, LOCK_UN);
        fclose($f);
        @unlink($ruta);
        return $resultado;
    }
    if ($escribir && $p !== $antes) {
        ftruncate($f, 0);
        rewind($f);
        fwrite($f, json_encode($p, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        fflush($f);
    }
    flock($f, LOCK_UN);
    fclose($f);
    return $resultado;
}

// ---------------------------------------------------------------------------
// Jugadores

function limpiarNombre($nombre) {
    $nombre = preg_replace('/[\x00-\x1F\x7F]+/u', '', (string) $nombre);
    $nombre = trim(preg_replace('/[\s\x{00A0}]+/u', ' ', (string) $nombre));
    if (function_exists('mb_substr')) $nombre = mb_substr($nombre, 0, LARGO_NOMBRE, 'UTF-8');
    else $nombre = substr($nombre, 0, LARGO_NOMBRE);
    if ($nombre === '') fallo('Escribe tu nombre.');
    return $nombre;
}

function nuevoJugador(&$p, $nombre) {
    $id = 'j' . $p['siguienteId']++;
    $token = bin2hex(random_bytes(16));
    $p['jugadores'][] = ['id' => $id, 'nombre' => $nombre, 'token' => $token, 'puntos' => 0, 'enRonda' => false];
    return [$id, $token];
}

function indiceJugador($p, $id) {
    foreach ($p['jugadores'] as $i => $j) if ($j['id'] === $id) return $i;
    return -1;
}

function jugador($p, $id) {
    $i = indiceJugador($p, $id);
    return $i < 0 ? null : $p['jugadores'][$i];
}

function idPorToken($p, $token) {
    foreach ($p['jugadores'] as $j) {
        if (is_string($token) && $token !== '' && hash_equals($j['token'], $token)) return $j['id'];
    }
    fallo('Ya no estás en esta partida.', 403);
}

function soloAnfitrion($p, $id) {
    if ($p['anfitrion'] !== $id) fallo('Solo quien creó la partida puede hacer esto.', 403);
}

function enRonda($p) {
    return array_values(array_filter($p['jugadores'], function ($j) { return $j['enRonda']; }));
}

// ---------------------------------------------------------------------------
// Rondas

function nuevaRonda(&$p) {
    if (count($p['jugadores']) < MIN_JUGADORES) fallo('Hacen falta al menos ' . MIN_JUGADORES . ' jugadores.');
    $palabras = cargarPalabras();
    if (!$palabras) fallo('No hay palabras. Añade alguna en «Editar palabras».', 500);

    // No repetir palabras hasta que se hayan usado todas
    $disponibles = array_values(array_diff($palabras, $p['usadas']));
    if (!$disponibles) {
        $p['usadas'] = [];
        $disponibles = $palabras;
    }
    $p['palabra'] = $disponibles[random_int(0, count($disponibles) - 1)];
    $p['usadas'][] = $p['palabra'];

    foreach ($p['jugadores'] as &$j) $j['enRonda'] = true;
    unset($j);

    $ids = array_column($p['jugadores'], 'id');
    $p['intruso'] = $ids[random_int(0, count($ids) - 1)];
    $otros = array_values(array_diff($ids, [$p['intruso']]));
    $p['empieza'] = $otros[random_int(0, count($otros) - 1)];
    $p['votos'] = [];
    $p['ultimo'] = null;
    $p['aviso'] = null;
    $p['ronda']++;
    $p['fase'] = 'ronda';
}

// Cuenta los votos, reparte puntos y pasa a la fase de resultado.
// Si pillan al intruso (el más votado, sin empate), cada uno que le votó gana 1 punto;
// si no, el intruso gana 2.
function cerrarRonda(&$p) {
    $recuento = [];
    foreach ($p['votos'] as $votante => $votado) {
        if (indiceJugador($p, $votante) >= 0) $recuento[$votado] = ($recuento[$votado] ?? 0) + 1;
    }
    $maximo = $recuento ? max($recuento) : 0;
    $masVotados = array_keys($recuento, $maximo, true);
    $pillado = $maximo > 0 && count($masVotados) === 1 && $masVotados[0] === $p['intruso'];

    $ganan = [];
    if ($pillado) {
        foreach ($p['votos'] as $votante => $votado) if ($votado === $p['intruso']) $ganan[] = $votante;
        $puntos = 1;
    } else {
        $ganan[] = $p['intruso'];
        $puntos = 2;
    }
    foreach ($p['jugadores'] as &$j) if (in_array($j['id'], $ganan, true)) $j['puntos'] += $puntos;
    unset($j);

    $intruso = jugador($p, $p['intruso']);
    $p['ultimo'] = [
        'palabra' => $p['palabra'],
        'intruso' => $intruso ? $intruso['nombre'] : '—',
        'pillado' => $pillado,
        'votos' => $recuento,
        'ganan' => $ganan,
        'puntos' => $puntos,
    ];
    $p['fase'] = 'resultado';
}

// Si ya han votado todos los que juegan la ronda, se cierra sola
function cerrarSiVotaronTodos(&$p) {
    if ($p['fase'] !== 'votacion') return;
    foreach (enRonda($p) as $j) if (!isset($p['votos'][$j['id']])) return;
    cerrarRonda($p);
}

// Saca a un jugador (porque se va o porque lo quita el anfitrión)
function sacarJugador(&$p, $id) {
    $i = indiceJugador($p, $id);
    if ($i < 0) return;
    $nombre = $p['jugadores'][$i]['nombre'];
    array_splice($p['jugadores'], $i, 1);
    if (!$p['jugadores']) {
        $p['borrar'] = true;
        return;
    }
    if ($p['anfitrion'] === $id) $p['anfitrion'] = $p['jugadores'][0]['id'];

    // Quitar su voto y los votos que tenía
    unset($p['votos'][$id]);
    foreach ($p['votos'] as $votante => $votado) if ($votado === $id) unset($p['votos'][$votante]);

    if (in_array($p['fase'], ['ronda', 'votacion'], true)) {
        if ($p['intruso'] === $id || count(enRonda($p)) < MIN_JUGADORES) {
            $p['fase'] = 'sala';
            $p['aviso'] = ($p['intruso'] === $id ? "$nombre era el intruso y se ha ido" : "$nombre se ha ido y no quedan jugadores suficientes") . '. Ronda anulada.';
            return;
        }
        if ($p['empieza'] === $id) {
            $ids = array_values(array_diff(array_column(enRonda($p), 'id'), [$p['intruso']]));
            $p['empieza'] = $ids[0];
        }
        cerrarSiVotaronTodos($p);
    }
}

// ---------------------------------------------------------------------------
// Lo que ve cada jugador (nunca se envía la palabra al intruso ni el intruso a los demás)

function vista($p, $id) {
    $yo = jugador($p, $id);
    $v = [
        'codigo' => $p['codigo'],
        'fase' => $p['fase'],
        'ronda' => $p['ronda'],
        'yo' => $id,
        'soyAnfitrion' => $p['anfitrion'] === $id,
        'anfitrion' => jugador($p, $p['anfitrion'])['nombre'],
        'aviso' => $p['aviso'],
        'minJugadores' => MIN_JUGADORES,
        'jugadores' => array_map(function ($j) use ($p) {
            return [
                'id' => $j['id'],
                'nombre' => $j['nombre'],
                'puntos' => $j['puntos'],
                'anfitrion' => $p['anfitrion'] === $j['id'],
                'enRonda' => $j['enRonda'],
                'haVotado' => $p['fase'] === 'votacion' && isset($p['votos'][$j['id']]),
            ];
        }, $p['jugadores']),
    ];
    if (in_array($p['fase'], ['ronda', 'votacion'], true)) {
        $v['juego'] = $yo['enRonda'];
        if ($yo['enRonda']) {
            $v['soyIntruso'] = $p['intruso'] === $id;
            $v['palabra'] = $v['soyIntruso'] ? null : $p['palabra'];
        }
        $empieza = jugador($p, $p['empieza']);
        $v['empieza'] = $empieza ? $empieza['nombre'] : null;
        if ($p['fase'] === 'votacion') {
            $v['miVoto'] = $p['votos'][$id] ?? null;
            $v['votosEmitidos'] = count($p['votos']);
            $v['votantes'] = count(enRonda($p));
        }
    }
    if (in_array($p['fase'], ['resultado', 'fin'], true)) $v['ultimo'] = $p['ultimo'];
    return $v;
}

// ---------------------------------------------------------------------------
// Peticiones

if ($_SERVER['REQUEST_METHOD'] !== 'POST') fallo('Usa POST.', 405);
$cuerpo = file_get_contents('php://input', false, null, 0, 4096);
$entrada = json_decode((string) $cuerpo, true);
if (!is_array($entrada)) fallo('Petición no válida.');
$accion = (string) ($entrada['accion'] ?? '');
$codigo = (string) ($entrada['codigo'] ?? '');
$token = (string) ($entrada['token'] ?? '');

prepararCarpeta();
limpiarPartidas();

switch ($accion) {
    case 'crear':
        $nombre = limpiarNombre($entrada['nombre'] ?? '');
        if (!cargarPalabras()) fallo('No hay palabras. Añade alguna en «Editar palabras».', 500);
        // Buscar un código libre; el archivo se crea con 'x' para no pisar otro igual
        for ($intento = 0; $intento < 50; $intento++) {
            $codigo = sprintf('%04d', random_int(0, 9999));
            if (glob(DIR_PARTIDAS . '/' . $codigo . '-*.json')) continue;
            $ruta = DIR_PARTIDAS . '/' . $codigo . '-' . bin2hex(random_bytes(8)) . '.json';
            $f = @fopen($ruta, 'x');
            if ($f) break;
        }
        if (empty($f)) fallo('No hay códigos libres ahora mismo. Prueba en un rato.', 503);
        $p = [
            'codigo' => $codigo,
            'creada' => time(),
            'fase' => 'sala',
            'ronda' => 0,
            'anfitrion' => 'j1',
            'siguienteId' => 1,
            'jugadores' => [],
            'palabra' => null,
            'intruso' => null,
            'empieza' => null,
            'votos' => [],
            'usadas' => [],
            'ultimo' => null,
            'aviso' => null,
        ];
        list($id, $token) = nuevoJugador($p, $nombre);
        fwrite($f, json_encode($p, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        fclose($f);
        responder(['codigo' => $codigo, 'token' => $token, 'estado' => vista($p, $id)]);

    case 'unirse':
        $nombre = limpiarNombre($entrada['nombre'] ?? '');
        responder(conPartida($codigo, function (&$p) use ($nombre, $codigo) {
            if ($p['fase'] === 'fin') fallo('Esa partida ya ha terminado.');
            if (count($p['jugadores']) >= MAX_JUGADORES) fallo('La partida está llena (' . MAX_JUGADORES . ' jugadores).');
            $minusculas = function ($t) { return function_exists('mb_strtolower') ? mb_strtolower($t, 'UTF-8') : strtolower($t); };
            foreach ($p['jugadores'] as $j) {
                if ($minusculas($j['nombre']) === $minusculas($nombre)) fallo('Ya hay alguien llamado ' . $j['nombre'] . ' en la partida. Usa otro nombre.');
            }
            list($id, $token) = nuevoJugador($p, $nombre);
            return ['codigo' => $codigo, 'token' => $token, 'estado' => vista($p, $id)];
        }));

    case 'estado':
        responder(conPartida($codigo, function (&$p) use ($token) {
            return vista($p, idPorToken($p, $token));
        }, false));

    case 'empezar':      // empezar la primera ronda o la siguiente
    case 'votacion':     // abrir la votación
    case 'resultado':    // cerrar la votación aunque falte alguien
    case 'terminar':     // terminar la partida
    case 'otra':         // jugar otra partida con los mismos, con los puntos a cero
        responder(conPartida($codigo, function (&$p) use ($token, $accion) {
            $id = idPorToken($p, $token);
            soloAnfitrion($p, $id);
            switch ($accion) {
                case 'empezar':
                    if (!in_array($p['fase'], ['sala', 'resultado'], true)) fallo('Ya hay una ronda en marcha.');
                    nuevaRonda($p);
                    break;
                case 'votacion':
                    if ($p['fase'] !== 'ronda') fallo('Ahora no se puede votar.');
                    $p['fase'] = 'votacion';
                    break;
                case 'resultado':
                    if ($p['fase'] !== 'votacion') fallo('No hay ninguna votación abierta.');
                    cerrarRonda($p);
                    break;
                case 'terminar':
                    if (in_array($p['fase'], ['ronda', 'votacion'], true)) $p['ultimo'] = null;
                    $p['fase'] = 'fin';
                    break;
                case 'otra':
                    if ($p['fase'] !== 'fin') fallo('La partida aún no ha terminado.');
                    foreach ($p['jugadores'] as &$j) {
                        $j['puntos'] = 0;
                        $j['enRonda'] = false;
                    }
                    unset($j);
                    $p['fase'] = 'sala';
                    $p['ronda'] = 0;
                    $p['ultimo'] = null;
                    $p['aviso'] = null;
                    break;
            }
            return vista($p, $id);
        }));

    case 'votar':
        $a = (string) ($entrada['a'] ?? '');
        responder(conPartida($codigo, function (&$p) use ($token, $a) {
            $id = idPorToken($p, $token);
            if ($p['fase'] !== 'votacion') fallo('La votación no está abierta.');
            $yo = jugador($p, $id);
            if (!$yo['enRonda']) fallo('Esta ronda no la juegas: entrarás en la siguiente.');
            $votado = jugador($p, $a);
            if (!$votado || !$votado['enRonda']) fallo('Ese jugador no está en la ronda.');
            if ($a === $id) fallo('No puedes votarte a ti.');
            $p['votos'][$id] = $a;
            cerrarSiVotaronTodos($p);
            return vista($p, $id);
        }));

    case 'salir':
        conPartida($codigo, function (&$p) use ($token) {
            sacarJugador($p, idPorToken($p, $token));
        });
        responder(['ok' => true]);

    case 'quitar':
        $quien = (string) ($entrada['id'] ?? '');
        responder(conPartida($codigo, function (&$p) use ($token, $quien) {
            $id = idPorToken($p, $token);
            soloAnfitrion($p, $id);
            if ($quien === $id) fallo('Para irte, usa «Salir».');
            sacarJugador($p, $quien);
            return vista($p, $id);
        }));

    default:
        fallo('Acción desconocida.');
}
