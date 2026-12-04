// app.js: El Intruso con varios móviles.
// Cada móvil guarda su sesión (código + token) en el navegador y pregunta el estado
// a api.php cada poco tiempo. Todo el texto de los jugadores se pinta con textContent.

const INTERVALO_MS = 1500;
const CLAVE_SESION = 'intruso.sesion';
const CLAVE_NOMBRE = 'intruso.nombre';
const CLAVE_TEMAS = 'intruso.temas';
const CIFRAS = 6;
const SECCIONES = ['menu', 'crear', 'unirse', 'enlace', 'instrucciones', 'partida'];

let sesion = null;        // { codigo, token }
let estado = null;        // último estado recibido
let ultimoJson = '';
let temporizador = null;
let pidiendo = false;
let palabraVisible = { ronda: -1, visible: false };
let listas = [];          // temas que se pueden elegir: [{ id, nombre, descripcion, palabras }]
let temasAbierto = false; // si el anfitrión tiene desplegada la lista para cambiar los temas
let codigoEnlace = null;  // código que venía en el enlace o el QR (?p=)
let vinoDelMenu = false;  // para que «Volver» vuelva atrás en el historial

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
    codigoEnlace = null;
    vinoDelMenu = false;
    history.replaceState(null, '', location.pathname);
    pintarInicio();
}

function entrar(respuesta) {
    guardarSesion(respuesta.codigo, respuesta.token);
    ocultarError();
    codigoEnlace = null;
    mostrar('partida');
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

// 123456 → «123 456», más fácil de leer en voz alta
function formatearCodigo(codigo) {
    return codigo.slice(0, 3) + '\u2009' + codigo.slice(3);
}

// ['A', 'B', 'C'] → «A, B y C»
function enumerar(nombres) {
    return nombres.length > 1 ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1] : (nombres[0] || '');
}

// Una casilla por tema, con su número de palabras y su descripción
function casillasTemas(elegidos, alCambiar) {
    return listas.map(l => el('label', { class: 'tema-opcion' },
        el('input', { type: 'checkbox', value: l.id, checked: elegidos.includes(l.id), onchange: alCambiar }),
        el('span', {},
            el('strong', {}, l.nombre), ' ', el('span', { class: 'cuenta' }, '(' + l.palabras + ')'),
            l.descripcion ? el('small', {}, l.descripcion) : null),
    ));
}

function temasMarcados(contenedor) {
    return [...contenedor.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
}

// Temas de la partida: todos los ven; el anfitrión puede cambiarlos entre rondas
function lineaTemas() {
    const texto = (estado.temas.length > 1 ? 'Temas: ' : 'Tema: ');
    const nombres = enumerar(estado.temasNombres.length ? estado.temasNombres : ['General']);
    if (!estado.soyAnfitrion || !listas.length) {
        return el('p', { class: 'suave centro' }, texto, el('strong', {}, nombres));
    }
    const contenedor = el('div', {});
    contenedor.append(...casillasTemas(estado.temas, e => {
        const marcados = temasMarcados(contenedor);
        if (!marcados.length) {
            e.target.checked = true;
            mostrarError('Elige al menos un tema.');
            return;
        }
        accionPartida('temas', { temas: marcados });
    }));
    return el('details', {
        class: 'temas cambiar-temas', open: temasAbierto,
        ontoggle: e => { temasAbierto = e.target.open; },
    }, el('summary', {}, texto, el('strong', {}, nombres)), contenedor);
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
        el('div', { class: 'codigo' }, formatearCodigo(estado.codigo)),
        qr,
        el('p', { class: 'suave centro' }, 'Que los demás escaneen el QR con la cámara, o que entren en ', location.host + location.pathname, ', pulsen «Unirme a una partida» y escriban el código.'),
        el('button', { class: 'btn btn-gray', onclick: compartir }, 'Compartir enlace'),
        lineaTemas(),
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
        try { await navigator.share({ title: 'El Intruso', text: 'Únete a mi partida de El Intruso', url }); return; } catch (e) { if (e.name === 'AbortError') return; }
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
        estado.soyAnfitrion ? lineaTemas() : null,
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
// Inicio: menú, crear, unirse, entrada por enlace e instrucciones

function mostrar(seccion) {
    for (const s of SECCIONES) $(s).classList.toggle('hidden', s !== seccion);
}

// Pantalla de inicio según la dirección: ?p=código (enlace o QR) o #crear, #unirse, #instrucciones
function pintarInicio() {
    if (sesion) return;
    if (codigoEnlace) {
        $('codigo-enlace').textContent = formatearCodigo(codigoEnlace);
        mostrar('enlace');
        enfocarSiVacio('nombre-enlace', 'enlace-btn');
        return;
    }
    const pantalla = location.hash.slice(1);
    if (!['crear', 'unirse', 'instrucciones'].includes(pantalla)) {
        mostrar('menu');
        return;
    }
    mostrar(pantalla);
    window.scrollTo(0, 0);
    if (pantalla === 'crear') enfocarSiVacio('nombre-crear');
    if (pantalla === 'unirse') enfocarSiVacio('nombre-unirse', 'codigo');
}

function enfocarSiVacio(campo, siguiente) {
    if (!$(campo).value) $(campo).focus();
    else if (siguiente) $(siguiente).focus();
}

function volverAlMenu() {
    ocultarError();
    if (vinoDelMenu) {
        vinoDelMenu = false;
        history.back();
    } else {
        history.replaceState(null, '', location.pathname);
        pintarInicio();
    }
}

window.addEventListener('hashchange', () => {
    if (sesion) return;
    vinoDelMenu = !$('menu').classList.contains('hidden') && location.hash !== '';
    ocultarError();
    pintarInicio();
});

for (const boton of document.querySelectorAll('.volver')) boton.addEventListener('click', volverAlMenu);

$('cancelar-enlace').addEventListener('click', () => {
    codigoEnlace = null;
    ocultarError();
    history.replaceState(null, '', location.pathname);
    pintarInicio();
});

function leerNombre(campo) {
    const nombre = $(campo).value.trim();
    if (!nombre) {
        mostrarError('Escribe tu nombre.');
        $(campo).focus();
        return null;
    }
    localStorage.setItem(CLAVE_NOMBRE, nombre);
    for (const otro of ['nombre-crear', 'nombre-unirse', 'nombre-enlace']) $(otro).value = nombre;
    return nombre;
}

// Ejecuta la petición con el botón desactivado y entra en la partida si sale bien
async function enviar(boton, peticion) {
    $(boton).disabled = true;
    try { entrar(await peticion()); } catch (e) { mostrarError(e); } finally { $(boton).disabled = false; }
}

function crear() {
    const nombre = leerNombre('nombre-crear');
    if (!nombre) return;
    const temas = temasMarcados($('temas-crear'));
    if (!temas.length) {
        mostrarError('Elige al menos un tema.');
        return;
    }
    localStorage.setItem(CLAVE_TEMAS, JSON.stringify(temas));
    enviar('crear-btn', () => api('crear', { nombre, temas }));
}

function unirse() {
    const nombre = leerNombre('nombre-unirse');
    if (!nombre) return;
    const codigo = $('codigo').value.replace(/\D/g, '');
    if (codigo.length !== CIFRAS) {
        mostrarError('El código son ' + CIFRAS + ' números.');
        $('codigo').focus();
        return;
    }
    enviar('unirse-btn', () => api('unirse', { codigo, nombre }));
}

function unirsePorEnlace() {
    const nombre = leerNombre('nombre-enlace');
    if (!nombre) return;
    enviar('enlace-btn', () => api('unirse', { codigo: codigoEnlace, nombre }));
}

$('crear-btn').addEventListener('click', crear);
$('unirse-btn').addEventListener('click', unirse);
$('enlace-btn').addEventListener('click', unirsePorEnlace);

$('codigo').addEventListener('input', () => {
    $('codigo').value = $('codigo').value.replace(/\D/g, '').slice(0, CIFRAS);
});

// Intro: en el nombre pasa al código; en el último campo, envía
const alPulsarIntro = {
    'nombre-crear': crear,
    'nombre-unirse': () => ($('codigo').value.length === CIFRAS ? unirse() : $('codigo').focus()),
    'codigo': unirse,
    'nombre-enlace': unirsePorEnlace,
};
for (const [campo, accion] of Object.entries(alPulsarIntro)) {
    $(campo).addEventListener('keydown', e => { if (e.key === 'Enter') accion(); });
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

// Temas para las casillas de «Crear partida» y las del anfitrión. Se marcan los que se
// eligieron la última vez (o la general, la primera vez).
async function cargarTemas() {
    try {
        listas = (await api('listas')).listas || [];
    } catch (e) {
        return;   // sin lista, se juega con la general
    }
    let guardados = [];
    try { guardados = JSON.parse(localStorage.getItem(CLAVE_TEMAS)) || []; } catch (e) { /* nada guardado */ }
    guardados = guardados.filter(id => listas.some(l => l.id === id));
    if (!guardados.length) guardados = [listas[0] ? listas[0].id : 'general'];
    $('temas-crear').replaceChildren(...casillasTemas(guardados, null));
    if (estado) { ultimoJson = ''; pintar(estado); }
}

// Al cargar: volver a la partida guardada, o preparar la unión con el código del enlace
(async function arrancar() {
    const nombre = localStorage.getItem(CLAVE_NOMBRE) || '';
    for (const campo of ['nombre-crear', 'nombre-unirse', 'nombre-enlace']) $(campo).value = nombre;
    cargarTemas();

    const codigoUrl = (new URLSearchParams(location.search).get('p') || '').replace(/\D/g, '');
    const guardada = leerSesion();
    const valida = guardada && /^\d+$/.test(guardada.codigo) && guardada.codigo.length === CIFRAS && guardada.token;

    if (valida && (!codigoUrl || codigoUrl === guardada.codigo)) {
        sesion = guardada;
        try {
            const actual = await api('estado', sesion);
            entrar({ codigo: sesion.codigo, token: sesion.token, estado: actual });
            return;
        } catch (e) {
            salirLocal();
            if (e.status !== 404 && e.status !== 403) mostrarError(e);
        }
    } else if (guardada && !valida) {
        localStorage.removeItem(CLAVE_SESION);
    }

    if (codigoUrl.length === CIFRAS) {
        codigoEnlace = codigoUrl;
        history.replaceState(null, '', '?p=' + codigoUrl);
    } else if (codigoUrl || location.search) {
        history.replaceState(null, '', location.pathname + location.hash);
    }
    pintarInicio();
})();
