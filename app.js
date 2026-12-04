// app.js: El Intruso con varios móviles.
// Cada móvil guarda su sesión (código + token) en el navegador y pregunta el estado
// a api.php cada poco tiempo. Todo el texto de los jugadores se pinta con textContent.

const INTERVALO_MS = 1500;
const CLAVE_SESION = 'intruso.sesion';
const CLAVE_NOMBRE = 'intruso.nombre';

let sesion = null;        // { codigo, token }
let estado = null;        // último estado recibido
let ultimoJson = '';
let temporizador = null;
let pidiendo = false;
let palabraVisible = { ronda: -1, visible: false };

const $ = id => document.getElementById(id);

// Crea un elemento: el('button', { class: 'btn', onclick: fn }, 'texto', otroElemento)
function el(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(atributos)) {
        if (valor === null || valor === undefined || valor === false) continue;
        if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
        else if (clave === 'class') nodo.className = valor;
        else nodo.setAttribute(clave, valor === true ? '' : valor);
    }
    for (const hijo of hijos.flat()) {
        if (hijo === null || hijo === undefined || hijo === false) continue;
        nodo.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
    }
    return nodo;
}

// ---------------------------------------------------------------------------
// Comunicación con el servidor

async function api(accion, datos = {}) {
    let respuesta;
    try {
        respuesta = await fetch('api.php', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion, ...datos }),
            cache: 'no-store',
        });
    } catch (e) {
        throw Object.assign(new Error('Sin conexión con el servidor. Reintentando…'), { red: true });
    }
    let json = null;
    try { json = await respuesta.json(); } catch (e) { /* respuesta no JSON */ }
    if (!respuesta.ok || !json || json.error) {
        throw Object.assign(new Error((json && json.error) || 'Error del servidor.'), { status: respuesta.status });
    }
    return json;
}

function accionPartida(accion, datos = {}) {
    return api(accion, { codigo: sesion.codigo, token: sesion.token, ...datos })
        .then(nuevo => { if (nuevo && nuevo.fase) pintar(nuevo); })
        .catch(mostrarError);
}

// ---------------------------------------------------------------------------
// Avisos

let temporizadorError = null;

function mostrarError(error) {
    const caja = $('error');
    caja.textContent = typeof error === 'string' ? error : error.message;
    caja.classList.remove('hidden');
    clearTimeout(temporizadorError);
    if (error && (error.status === 403 || error.status === 404) && sesion) {
        salirLocal();   // la partida ya no existe o nos han sacado: el aviso se queda en el inicio
    } else if (sesion && !(error && error.red)) {
        temporizadorError = setTimeout(ocultarError, 6000);
    }
}

function ocultarError() {
    $('error').classList.add('hidden');
}

// ---------------------------------------------------------------------------
// Sesión

function guardarSesion(codigo, token) {
    sesion = { codigo, token };
    localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    history.replaceState(null, '', '?p=' + codigo);
}

function leerSesion() {
    try { return JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch (e) { return null; }
}

// Vuelve a la pantalla de inicio sin avisar al servidor
function salirLocal() {
    clearInterval(temporizador);
    temporizador = null;
    localStorage.removeItem(CLAVE_SESION);
    sesion = null;
    estado = null;
    ultimoJson = '';
    history.replaceState(null, '', location.pathname);
    $('partida').classList.add('hidden');
    $('inicio').classList.remove('hidden');
}

function entrar(respuesta) {
    guardarSesion(respuesta.codigo, respuesta.token);
    ocultarError();
    $('inicio').classList.add('hidden');
    $('partida').classList.remove('hidden');
    pintar(respuesta.estado);
    empezarSondeo();
}

function empezarSondeo() {
    clearInterval(temporizador);
    temporizador = setInterval(sondear, INTERVALO_MS);
}

async function sondear() {
    if (!sesion || pidiendo || document.hidden) return;
    pidiendo = true;
    try {
        pintar(await api('estado', sesion));
        if ($('error').textContent.startsWith('Sin conexión')) ocultarError();
    } catch (e) {
        if (e.status === 404 || e.status === 403) {
            salirLocal();
            mostrarError(e.status === 404 ? 'La partida se ha cerrado (por inactividad o porque se fueron todos).' : 'Ya no estás en esta partida.');
        } else {
            mostrarError(e);
        }
    } finally {
        pidiendo = false;
    }
}

// ---------------------------------------------------------------------------
// Pantallas

function pintar(nuevo) {
    const json = JSON.stringify(nuevo);
    if (json === ultimoJson) return;
    ultimoJson = json;
    estado = nuevo;
    if (palabraVisible.ronda !== estado.ronda) palabraVisible = { ronda: estado.ronda, visible: false };

    const contenido = $('contenido');
    contenido.replaceChildren();
    if (estado.aviso) contenido.append(el('div', { class: 'aviso aviso-info' }, estado.aviso));
    const pantallas = { sala: pantallaSala, ronda: pantallaRonda, votacion: pantallaVotacion, resultado: pantallaResultado, fin: pantallaFin };
    contenido.append(...[pantallas[estado.fase]()].flat(Infinity).filter(Boolean));
}

function nombreDe(id) {
    const j = estado.jugadores.find(j => j.id === id);
    return j ? j.nombre : '—';
}

function urlPartida() {
    return location.origin + location.pathname + '?p=' + estado.codigo;
}

// Lista de jugadores. opciones: { puntos, votos, quitar }
function listaJugadores(opciones = {}) {
    const ordenados = opciones.puntos ? [...estado.jugadores].sort((a, b) => b.puntos - a.puntos) : estado.jugadores;
    return el('ul', { class: 'jugadores' }, ordenados.map(j => {
        const etiquetas = [];
        if (j.anfitrion) etiquetas.push('anfitrión');
        if (j.id === estado.yo) etiquetas.push('tú');
        if (opciones.esperando && !j.enRonda) etiquetas.push('entra en la siguiente');
        if (opciones.votos && j.enRonda) etiquetas.push(j.haVotado ? 'ha votado' : 'votando…');
        return el('li', { class: j.id === estado.yo ? 'yo' : null },
            el('span', { class: 'nombre' }, j.nombre, ' ', el('span', { class: 'etiqueta' }, etiquetas.join(' · '))),
            opciones.puntos ? el('span', { class: 'puntos' }, j.puntos + (j.puntos === 1 ? ' punto' : ' puntos')) : null,
            opciones.quitar && estado.soyAnfitrion && j.id !== estado.yo
                ? el('button', { class: 'quitar', title: 'Quitar a ' + j.nombre, 'aria-label': 'Quitar a ' + j.nombre, onclick: () => quitar(j) }, '✕')
                : null,
        );
    }));
}

function quitar(j) {
    if (confirm('¿Quitar a ' + j.nombre + ' de la partida?')) accionPartida('quitar', { id: j.id });
}

function esperaAnfitrion(texto) {
    return el('p', { class: 'suave centro' }, texto.replace('{anfitrion}', estado.anfitrion));
}

function pantallaSala() {
    const faltan = estado.minJugadores - estado.jugadores.length;
    const qr = el('div', { class: 'qr' });
    try { qr.innerHTML = QR.svg(urlPartida()); } catch (e) { qr.classList.add('hidden'); }
    return [
        el('p', { class: 'suave centro', style: 'margin: 0' }, 'Código de la partida'),
        el('div', { class: 'codigo' }, estado.codigo),
        qr,
        el('p', { class: 'suave centro' }, 'Escanea el QR con la cámara o entra en ', location.host + location.pathname, ' y escribe el código.'),
        el('button', { class: 'btn btn-gray', onclick: compartir }, 'Compartir enlace'),
        el('h2', {}, 'Jugadores (' + estado.jugadores.length + ')'),
        listaJugadores({ quitar: true }),
        estado.soyAnfitrion
            ? [
                el('button', { class: 'btn btn-main', disabled: faltan > 0, onclick: () => accionPartida('empezar') }, 'Empezar'),
                faltan > 0 ? el('p', { class: 'suave centro' }, 'Falta' + (faltan > 1 ? 'n ' : ' ') + faltan + ' jugador' + (faltan > 1 ? 'es' : '') + ' para empezar.') : null,
            ]
            : esperaAnfitrion('Esperando a que {anfitrion} empiece la partida…'),
    ];
}

async function compartir() {
    const url = urlPartida();
    if (navigator.share) {
        try { await navigator.share({ title: 'El Intruso', text: 'Únete a la partida ' + estado.codigo, url }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
        await navigator.clipboard.writeText(url);
        alert('Enlace copiado: ' + url);
    } catch (e) {
        prompt('Copia este enlace:', url);
    }
}

function tarjetaPalabra() {
    if (!estado.juego) {
        return el('div', { class: 'aviso aviso-info' }, 'Esta ronda ya había empezado cuando entraste. Juegas en la siguiente.');
    }
    const visible = palabraVisible.visible;
    const clase = 'tarjeta' + (!visible ? ' tapada' : estado.soyIntruso ? ' intruso' : '');
    const contenido = !visible
        ? ['Toca para ver tu palabra', el('small', {}, 'Que nadie más vea la pantalla')]
        : estado.soyIntruso
            ? ['Eres el intruso', el('small', {}, 'Disimula: no sabes la palabra')]
            : [estado.palabra, el('small', {}, 'Toca para taparla')];
    return el('div', {
        class: clase, role: 'button', tabindex: '0',
        onclick: () => { palabraVisible.visible = !palabraVisible.visible; ultimoJson = ''; pintar(estado); },
    }, contenido);
}

function pantallaRonda() {
    return [
        el('h2', {}, 'Ronda ' + estado.ronda),
        tarjetaPalabra(),
        estado.empieza ? el('p', { class: 'centro' }, 'Empieza hablando: ', el('strong', {}, estado.empieza)) : null,
        el('p', { class: 'suave centro' }, 'Por turnos, cada uno dice algo sobre la palabra sin decirla.'),
        estado.soyAnfitrion
            ? el('button', { class: 'btn btn-main', onclick: () => accionPartida('votacion') }, 'Pasar a votar')
            : esperaAnfitrion('Cuando hayáis hablado todos, {anfitrion} abrirá la votación.'),
        el('h2', {}, 'Jugadores'),
        listaJugadores({ quitar: true, esperando: true }),
    ];
}

function pantallaVotacion() {
    const partes = [el('h2', {}, '¿Quién es el intruso?')];
    if (estado.juego) {
        const candidatos = estado.jugadores.filter(j => j.enRonda && j.id !== estado.yo);
        partes.push(
            el('p', { class: 'suave centro' }, estado.miVoto ? 'Puedes cambiar tu voto hasta que se cierre.' : 'Toca a quien creas que es el intruso.'),
            ...candidatos.map(j => el('button', {
                class: 'btn ' + (estado.miVoto === j.id ? 'btn-main btn-elegido' : 'btn-gray'),
                onclick: () => accionPartida('votar', { a: j.id }),
            }, (estado.miVoto === j.id ? '✓ ' : '') + j.nombre)),
            tarjetaPalabra(),
        );
    } else {
        partes.push(el('div', { class: 'aviso aviso-info' }, 'Esta ronda no la juegas: entras en la siguiente.'));
    }
    partes.push(el('p', { class: 'centro' }, 'Han votado ' + estado.votosEmitidos + ' de ' + estado.votantes + '.'));
    if (estado.soyAnfitrion) {
        partes.push(el('button', { class: 'btn btn-red', onclick: () => accionPartida('resultado') }, 'Ver resultado ya'));
    }
    partes.push(listaJugadores({ quitar: true, votos: true }));
    return partes;
}

function bloqueResultado() {
    const u = estado.ultimo;
    if (!u) return null;
    const recuento = Object.entries(u.votos).sort((a, b) => b[1] - a[1]);
    const ganadores = u.ganan.map(nombreDe).join(', ');
    return [
        el('div', { class: 'resultado' },
            u.pillado ? '¡Pillado! ' : '¡Se ha escapado! ',
            'El intruso era ', el('strong', {}, u.intruso), el('br'),
            'La palabra era ', el('strong', {}, u.palabra)),
        el('p', { class: 'centro suave' }, ganadores ? ganadores + ' gana' + (u.ganan.length > 1 ? 'n ' : ' ') + u.puntos + (u.puntos === 1 ? ' punto.' : ' puntos.') : 'Nadie gana puntos.'),
        recuento.length
            ? el('p', { class: 'centro suave' }, 'Votos: ' + recuento.map(([id, n]) => nombreDe(id) + ' ' + n).join(' · '))
            : el('p', { class: 'centro suave' }, 'Nadie votó.'),
    ];
}

function pantallaResultado() {
    return [
        el('h2', {}, 'Ronda ' + estado.ronda),
        bloqueResultado(),
        el('h2', {}, 'Puntos'),
        listaJugadores({ puntos: true, quitar: true }),
        estado.soyAnfitrion
            ? [
                el('button', { class: 'btn btn-main', disabled: estado.jugadores.length < estado.minJugadores, onclick: () => accionPartida('empezar') }, 'Siguiente ronda'),
                el('button', { class: 'btn btn-gray', onclick: () => { if (confirm('¿Terminar la partida?')) accionPartida('terminar'); } }, 'Terminar partida'),
            ]
            : esperaAnfitrion('Esperando a que {anfitrion} empiece la siguiente ronda…'),
    ];
}

function pantallaFin() {
    const max = Math.max(...estado.jugadores.map(j => j.puntos));
    const ganadores = estado.jugadores.filter(j => j.puntos === max && max > 0).map(j => j.nombre);
    return [
        el('h2', {}, 'Fin de la partida'),
        ganadores.length
            ? el('div', { class: 'resultado' }, ganadores.length > 1 ? 'Ganan ' : 'Gana ', el('strong', {}, ganadores.join(' y ')))
            : null,
        bloqueResultado(),
        listaJugadores({ puntos: true }),
        estado.soyAnfitrion
            ? el('button', { class: 'btn btn-main', onclick: () => accionPartida('otra') }, 'Jugar otra vez')
            : esperaAnfitrion('Si {anfitrion} quiere, podéis jugar otra vez.'),
    ];
}

// ---------------------------------------------------------------------------
// Inicio

function leerNombre() {
    const nombre = $('nombre').value.trim();
    if (!nombre) {
        mostrarError('Escribe tu nombre.');
        $('nombre').focus();
        return null;
    }
    localStorage.setItem(CLAVE_NOMBRE, nombre);
    return nombre;
}

function ocupado(boton, si) {
    boton.disabled = si;
}

$('crear').addEventListener('click', async () => {
    const nombre = leerNombre();
    if (!nombre) return;
    ocupado($('crear'), true);
    try { entrar(await api('crear', { nombre })); } catch (e) { mostrarError(e); } finally { ocupado($('crear'), false); }
});

$('unirse').addEventListener('click', async () => {
    const codigo = $('codigo').value.replace(/\D/g, '');
    if (codigo.length !== 4) {
        mostrarError('El código son 4 números.');
        $('codigo').focus();
        return;
    }
    const nombre = leerNombre();
    if (!nombre) return;
    ocupado($('unirse'), true);
    try { entrar(await api('unirse', { codigo, nombre })); } catch (e) { mostrarError(e); } finally { ocupado($('unirse'), false); }
});

$('codigo').addEventListener('input', () => {
    $('codigo').value = $('codigo').value.replace(/\D/g, '').slice(0, 4);
});

for (const [campo, boton] of [['nombre', null], ['codigo', 'unirse']]) {
    $(campo).addEventListener('keydown', e => {
        if (e.key !== 'Enter') return;
        if (boton || $('codigo').value.length === 4) $('unirse').click();
        else $('crear').click();
    });
}

$('salir').addEventListener('click', async () => {
    if (!sesion || !confirm('¿Salir de la partida?')) return;
    const { codigo, token } = sesion;
    salirLocal();
    ocultarError();
    try { await api('salir', { codigo, token }); } catch (e) { /* ya no importa */ }
});

document.addEventListener('visibilitychange', () => {
    if (!document.hidden) sondear();
});

// Al cargar: volver a la partida guardada o preparar la unión con el código de la URL
(async function arrancar() {
    $('nombre').value = localStorage.getItem(CLAVE_NOMBRE) || '';
    const codigoUrl = (new URLSearchParams(location.search).get('p') || '').replace(/\D/g, '').slice(0, 4);
    const guardada = leerSesion();

    if (guardada && guardada.codigo && guardada.token && (!codigoUrl || codigoUrl === guardada.codigo)) {
        sesion = guardada;
        try {
            const actual = await api('estado', sesion);
            entrar({ codigo: sesion.codigo, token: sesion.token, estado: actual });
            return;
        } catch (e) {
            salirLocal();
            if (e.status !== 404 && e.status !== 403) mostrarError(e);
        }
    }

    if (codigoUrl) {
        $('codigo').value = codigoUrl;
        history.replaceState(null, '', '?p=' + codigoUrl);
        ($('nombre').value ? $('unirse') : $('nombre')).focus();
    }
})();
