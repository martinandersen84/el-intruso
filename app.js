// app.js: El Intruso. Todo el juego está en esta página:
//  - Con varios móviles: cada móvil guarda su sesión (código + token) en el navegador y
//    pregunta el estado a api.php cada poco tiempo.
//  - Con un solo móvil: la partida se guarda en el propio navegador y el móvil pasa de mano
//    en mano; a api.php solo se le piden las palabras de los temas.
// Todo el texto que escriben los jugadores se pinta con textContent.

const INTERVALO_MS = 1500;
const MS_PALABRA = 3000;          // lo que se ve la palabra antes de taparse sola
const CIFRAS = 6;
const MIN_JUGADORES = 3;
const MAX_JUGADORES = 16;
const LARGO_NOMBRE = 20;
const CLAVE_SESION = 'intruso.sesion';
const CLAVE_NOMBRE = 'intruso.nombre';
const CLAVE_TEMAS = 'intruso.temas';
const CLAVE_LOCAL = 'intruso.unMovil';
const CLAVE_NOMBRES_LOCAL = 'intruso.unMovil.nombres';
const SECCIONES = ['menu', 'crear', 'unirse', 'enlace', 'instrucciones', 'partida', 'local'];
const COLORES = ['#ffd23f', '#ff8fc0', '#2dd4bf', '#ff9b7a', '#b69cff', '#7cc4ff', '#b5e655', '#ffb347'];
const ICONOS_TEMA = { general: '🎲', deportes: '⚽', musica: '🎵', peliculas: '🎬', series: '📺' };
const SVG_OJO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';

let listas = [];          // temas que se pueden elegir: [{ id, nombre, descripcion, palabras }]
let temasAbierto = false; // si está desplegada la lista para cambiar los temas entre rondas

// Varios móviles
let sesion = null;        // { codigo, token }
let estado = null;        // último estado recibido
let ultimoJson = '';
let temporizador = null;
let pidiendo = false;
let codigoEnlace = null;  // código que venía en el enlace o el QR (?p=)
let vinoDelMenu = false;  // para que «Volver» vuelva atrás en el historial

// Un solo móvil
let local = null;         // la partida guardada en este navegador
let ocupado = false;      // pidiendo las palabras de la ronda

const $ = id => document.getElementById(id);

// Crea un elemento: el('button', { class: 'boton', onclick: fn }, 'texto', otroElemento)
function el(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [clave, valor] of Object.entries(atributos)) {
        if (valor === null || valor === undefined || valor === false) continue;
        if (clave.startsWith('on')) nodo.addEventListener(clave.slice(2), valor);
        else if (clave === 'class') nodo.className = valor;
        else nodo.setAttribute(clave, valor === true ? '' : valor);
    }
    for (const hijo of hijos.flat(Infinity)) {
        if (hijo === null || hijo === undefined || hijo === false) continue;
        nodo.append(hijo instanceof Node ? hijo : document.createTextNode(String(hijo)));
    }
    return nodo;
}

function boton(texto, accion, clase = '', extra = {}) {
    return el('button', { type: 'button', class: ('boton ' + clase).trim(), onclick: accion, ...extra }, texto);
}

function leerJSON(clave, porDefecto) {
    try {
        const valor = JSON.parse(localStorage.getItem(clave));
        return valor === null || valor === undefined ? porDefecto : valor;
    } catch (e) {
        return porDefecto;
    }
}

function guardarJSON(clave, valor) {
    try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (e) { /* sin espacio o bloqueado */ }
}

const minusculas = texto => texto.toLocaleLowerCase('es');

// Número al azar de 0 a n-1, con el generador seguro del navegador
function azar(n) {
    if (!window.crypto || !crypto.getRandomValues) return Math.floor(Math.random() * n);
    const limite = Math.floor(0x100000000 / n) * n;
    const numero = new Uint32Array(1);
    do { crypto.getRandomValues(numero); } while (numero[0] >= limite);
    return numero[0] % n;
}

// 123456 → «123 456», más fácil de leer en voz alta
function formatearCodigo(codigo) {
    return codigo.slice(0, 3) + ' ' + codigo.slice(3);
}

// ['A', 'B', 'C'] → «A, B y C»
function enumerar(nombres) {
    return nombres.length > 1 ? nombres.slice(0, -1).join(', ') + ' y ' + nombres[nombres.length - 1] : (nombres[0] || '');
}

function plural(n, uno, varios) {
    return n + ' ' + (n === 1 ? uno : varios);
}

// Nombre sin caracteres de control ni espacios de más, de LARGO_NOMBRE letras como mucho
function limpiarNombre(texto) {
    const limpio = String(texto).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
    return [...limpio].slice(0, LARGO_NOMBRE).join('');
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
// Avisos flotantes y preguntas

let temporizadorAviso = null;
let avisoFijo = false;    // el de «sin conexión», que se queda hasta que vuelve

function avisar(texto, { tipo = 'error', fijo = false } = {}) {
    const caja = $('aviso');
    caja.textContent = texto;
    caja.className = 'toast ' + tipo;
    caja.hidden = false;
    avisoFijo = fijo;
    clearTimeout(temporizadorAviso);
    if (!fijo) temporizadorAviso = setTimeout(ocultarAviso, Math.max(4000, texto.length * 70));
}

function ocultarAviso() {
    clearTimeout(temporizadorAviso);
    avisoFijo = false;
    $('aviso').hidden = true;
}

function mostrarError(error) {
    avisar(typeof error === 'string' ? error : error.message, { fijo: !!(error && error.red) });
    if (error && (error.status === 403 || error.status === 404) && sesion) {
        soltarSesion();   // la partida ya no existe o nos han sacado
    }
}

$('aviso').addEventListener('click', ocultarAviso);

let resolverPregunta = null;

function abrirCapa(...hijos) {
    const panel = el('div', { class: 'capa-panel', role: 'dialog', 'aria-modal': 'true' }, ...hijos);
    panel.addEventListener('click', e => e.stopPropagation());
    $('capa').replaceChildren(panel);
    $('capa').hidden = false;
    const enfocar = panel.querySelector('.enfocar') || panel.querySelector('button');
    if (enfocar) enfocar.focus();
}

function cerrarCapa() {
    $('capa').hidden = true;
    $('capa').replaceChildren();
    if (resolverPregunta) {
        const resolver = resolverPregunta;
        resolverPregunta = null;
        resolver(false);
    }
}

$('capa').addEventListener('click', cerrarCapa);
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('capa').hidden) cerrarCapa();
});

// Pregunta con dos botones; devuelve una promesa con true si se acepta
function preguntar(texto, { si = 'Sí', detalle = null, peligro = false } = {}) {
    if (resolverPregunta) cerrarCapa();
    return new Promise(resolver => {
        resolverPregunta = resolver;
        const responder = valor => {
            resolverPregunta = null;
            cerrarCapa();
            resolver(valor);
        };
        abrirCapa(
            el('p', { class: 'capa-texto' }, texto),
            detalle ? el('p', { class: 'nota' }, detalle) : null,
            el('div', { class: 'fila' },
                boton('Cancelar', () => responder(false), 'fantasma peque'),
                boton(si, () => responder(true), 'peque ' + (peligro ? 'coral' : ''))),
        );
    });
}

// ---------------------------------------------------------------------------
// Cabecera y secciones

let alPulsarAtras = null;

function cabecera({ titulo = '', atras = null, codigo = null, salir = false } = {}) {
    $('titulo').textContent = titulo;
    $('atras').hidden = !atras;
    if (atras) {
        $('atras-texto').textContent = atras.texto;
        alPulsarAtras = atras.accion;
    }
    $('chip-codigo').hidden = !codigo;
    if (codigo) $('chip-codigo-texto').textContent = formatearCodigo(codigo);
    $('salir').hidden = !salir;
}

function mostrar(seccion, datosCabecera = null) {
    for (const s of SECCIONES) $(s).hidden = s !== seccion;
    $('cabecera').hidden = seccion === 'menu';
    if (datosCabecera) cabecera(datosCabecera);
}

// Vuelca una pantalla dibujada desde aquí en su sección (partida o local)
function volcar(seccion, pantalla, animar) {
    const cuerpo = $(seccion + '-cuerpo');
    const alto = animar ? 0 : cuerpo.scrollTop;
    cuerpo.classList.remove('anim');   // solo se anima al cambiar de pantalla, no al refrescar
    cuerpo.replaceChildren(...[pantalla.cuerpo].flat(Infinity).filter(Boolean));
    $(seccion + '-acciones').replaceChildren(...[pantalla.acciones].flat(Infinity).filter(Boolean));
    cuerpo.scrollTop = alto;
    if (animar) {
        void cuerpo.offsetWidth;   // para que la animación vuelva a empezar
        cuerpo.classList.add('anim');
    }
}

$('atras').addEventListener('click', () => { if (alPulsarAtras) alPulsarAtras(); });

// ---------------------------------------------------------------------------
// La tarjeta con la palabra: se ve al tocarla y se tapa sola a los MS_PALABRA
// milisegundos. Se puede volver a mirar, pero nunca se queda destapada.

let revelada = null;      // { clave, hasta }: la tarjeta destapada y hasta cuándo
let temporizadorTapar = null;

// opciones: { clave, palabra, intruso, compacta, alRevelar }
function tarjetaPalabra(opciones) {
    const nodo = el('button', { type: 'button', class: 'tarjeta' });
    nodo.opciones = opciones;
    nodo.addEventListener('click', () => {
        if (estaRevelada(opciones.clave)) {
            tapar();
        } else {
            revelar(opciones.clave);
            if (opciones.alRevelar) opciones.alRevelar();
        }
    });
    dibujarTarjeta(nodo);
    return nodo;
}

function estaRevelada(clave) {
    return !!revelada && revelada.clave === clave && Date.now() < revelada.hasta;
}

function revelar(clave) {
    revelada = { clave, hasta: Date.now() + MS_PALABRA };
    clearTimeout(temporizadorTapar);
    temporizadorTapar = setTimeout(tapar, MS_PALABRA);
    redibujarTarjetas();
}

function tapar() {
    clearTimeout(temporizadorTapar);
    if (!revelada) return;
    revelada = null;
    redibujarTarjetas();
}

function redibujarTarjetas() {
    for (const nodo of document.querySelectorAll('.tarjeta')) dibujarTarjeta(nodo);
}

function dibujarTarjeta(nodo) {
    const o = nodo.opciones;
    const compacta = o.compacta ? ' compacta' : '';
    if (!estaRevelada(o.clave)) {
        const ojo = el('span', { class: 'ojo', 'aria-hidden': 'true' });
        ojo.innerHTML = SVG_OJO;
        nodo.className = 'tarjeta tapada' + compacta;
        nodo.replaceChildren(...(o.compacta
            ? [el('span', { class: 'tarjeta-titulo' }, 'Toca para ver tu palabra')]
            : [ojo, el('span', { class: 'tarjeta-titulo' }, 'Toca para ver tu palabra'), el('small', {}, 'Que nadie más mire · se tapa a los 3 segundos')]));
        return;
    }
    const resto = Math.max(0, revelada.hasta - Date.now());
    const barra = el('span', { class: 'cuenta-atras' },
        el('span', { style: '--resto:' + resto + 'ms;--desde:' + (resto / MS_PALABRA).toFixed(3) }));
    if (o.intruso) {
        nodo.className = 'tarjeta abierta intruso' + compacta;
        nodo.replaceChildren(...(o.compacta
            ? [el('span', { class: 'tarjeta-palabra' }, '🕵️ Eres el intruso'), barra]
            : [el('span', { class: 'tarjeta-emoji', 'aria-hidden': 'true' }, '🕵️'), el('span', { class: 'tarjeta-palabra' }, 'Eres el intruso'), el('small', {}, 'Disimula: no sabes la palabra'), barra]));
    } else {
        nodo.className = 'tarjeta abierta' + compacta;
        nodo.replaceChildren(
            el('small', {}, 'Tu palabra'),
            el('span', { class: 'tarjeta-palabra' + (o.palabra.length > 13 ? ' larga' : '') }, o.palabra),
            barra);
    }
}

// Al cambiar de aplicación o bloquear el móvil, la palabra se tapa
document.addEventListener('visibilitychange', () => {
    if (document.hidden) tapar();
    else sondear();
});
window.addEventListener('pagehide', tapar);

// ---------------------------------------------------------------------------
// Piezas comunes: jugadores, temas, votos y resultados

function colorDe(nombre) {
    let h = 0;
    for (const c of minusculas(nombre)) h = (h * 31 + c.codePointAt(0)) >>> 0;
    return COLORES[h % COLORES.length];
}

function avatar(nombre, tam = null) {
    const inicial = ([...nombre.trim()][0] || '?').toLocaleUpperCase('es');
    return el('span', { class: 'avatar', 'aria-hidden': 'true', style: '--c:' + colorDe(nombre) + (tam ? ';--tam:' + tam + 'px' : '') }, inicial);
}

// j: { nombre, anfitrion, yo, fuera }
function chip(j, quitar = null) {
    return el('span', { class: 'chip' + (j.yo ? ' yo' : '') + (j.fuera ? ' fuera' : '') },
        avatar(j.nombre),
        el('span', { class: 'chip-nombre' }, j.nombre),
        j.anfitrion ? el('span', { class: 'corona', title: 'Anfitrión', 'aria-label': 'anfitrión' }, '👑') : null,
        j.yo ? el('small', {}, 'tú') : null,
        j.fuera ? el('small', {}, 'siguiente ronda') : null,
        quitar ? botonQuitar(j.nombre, quitar) : null);
}

function botonQuitar(nombre, quitar) {
    return el('button', { type: 'button', class: 'chip-quitar', title: 'Quitar a ' + nombre, 'aria-label': 'Quitar a ' + nombre, onclick: quitar }, '✕');
}

function espera(texto) {
    return el('div', { class: 'espera' }, texto);
}

function quienEmpieza(nombre) {
    return el('div', { class: 'empieza' },
        avatar(nombre, 44),
        el('div', {}, el('span', { class: 'etiqueta' }, 'Empieza hablando'), el('strong', {}, nombre)));
}

// Puntos de cada uno [{ clave, nombre, puntos }], ordenados, en dos columnas si son muchos.
// Los que acaban de ganar puntos salen resaltados, y el propio jugador, con borde.
function marcador(jugadores, { ganan = [], yo = null } = {}) {
    const orden = [...jugadores].sort((a, b) => b.puntos - a.puntos);
    return el('ol', { class: 'marcador' + (orden.length > 5 ? ' dos' : '') }, orden.map(j => el('li', {
        class: [ganan.includes(j.clave) ? 'gana' : '', j.clave === yo ? 'yo' : ''].join(' ').trim() || null,
    },
    avatar(j.nombre, 28),
    el('span', { class: 'nombre' }, j.nombre),
    ganan.includes(j.clave) ? el('span', { class: 'sube', 'aria-hidden': 'true' }, '▲') : null,
    el('span', { class: 'puntos', 'aria-label': plural(j.puntos, 'punto', 'puntos') }, j.puntos))));
}

// Botones para votar [{ clave, nombre }]
function rejillaVotos(candidatos, elegido, alElegir) {
    return el('div', { class: 'votos' + (candidatos.length > 8 ? ' muchos' : '') }, candidatos.map(c => el('button', {
        type: 'button', class: 'voto' + (c.clave === elegido ? ' elegido' : ''), 'aria-pressed': c.clave === elegido ? 'true' : 'false',
        onclick: () => alElegir(c.clave),
    }, avatar(c.nombre, 32), el('span', { class: 'nombre' }, c.nombre))));
}

// El resultado de la ronda: u = { palabra, intruso, pillado, votos, ganan, puntos }
function bloqueResultado(u, nombreDe) {
    if (!u) return null;
    const recuento = Object.entries(u.votos).sort((a, b) => b[1] - a[1]);
    const ganadores = u.ganan.map(nombreDe);
    return [
        el('div', { class: 'veredicto ' + (u.pillado ? 'pillado' : 'escapado') },
            el('div', { class: 'veredicto-titulo' }, u.pillado ? '¡Pillado! 🎉' : '¡Se ha escapado! 🕵️'),
            el('p', {}, 'El intruso era ', el('strong', {}, u.intruso)),
            el('p', {}, 'La palabra era ', el('strong', {}, u.palabra))),
        el('p', { class: 'nota centro' },
            ganadores.length ? enumerar(ganadores) + (ganadores.length > 1 ? ' ganan ' : ' gana ') + plural(u.puntos, 'punto', 'puntos') + '. ' : 'Nadie gana puntos. ',
            recuento.length ? 'Votos: ' + recuento.map(([id, n]) => nombreDe(id) + ' ' + n).join(' · ') : 'Nadie votó.'),
    ];
}

function podio(jugadores) {
    const maximo = Math.max(0, ...jugadores.map(j => j.puntos));
    const ganadores = jugadores.filter(j => j.puntos === maximo && maximo > 0).map(j => j.nombre);
    return el('div', { class: 'podio centrado' },
        el('div', { class: 'trofeo', 'aria-hidden': 'true' }, ganadores.length ? '🏆' : '🤝'),
        el('div', { class: 'podio-titulo' }, ganadores.length ? (ganadores.length > 1 ? 'Ganan ' : 'Gana ') + enumerar(ganadores) : 'Nadie ha sumado puntos'),
        ganadores.length ? el('p', { class: 'nota' }, 'con ' + plural(maximo, 'punto', 'puntos')) : null);
}

function puntosProgreso(actual, total) {
    const puntos = [];
    for (let i = 0; i < total; i++) puntos.push(el('span', { class: i < actual ? 'hecho' : i === actual ? 'ahora' : null }));
    return el('div', { class: 'progreso-puntos', 'aria-label': (actual + 1) + ' de ' + total }, puntos);
}

// Una casilla por tema, con su icono, su número de palabras y su descripción.
// alCambiar(marcados) puede devolver false para deshacer el cambio.
function rejillaTemas(elegidos, alCambiar) {
    const rejilla = el('div', { class: 'temas-rejilla' });
    const disponibles = listas.length ? listas : [{ id: 'general', nombre: 'General', descripcion: '', palabras: null }];
    rejilla.append(...disponibles.map(l => el('label', { class: 'tema' },
        el('input', {
            type: 'checkbox', value: l.id, checked: elegidos.includes(l.id),
            onchange: alCambiar ? e => { if (alCambiar(temasMarcados(rejilla)) === false) e.target.checked = !e.target.checked; } : null,
        }),
        el('span', { class: 'tema-caja' },
            el('span', { class: 'tema-cabeza' },
                el('span', { class: 'tema-icono', 'aria-hidden': 'true' }, ICONOS_TEMA[l.id] || '🃏'),
                el('span', { class: 'tema-nombre' }, l.nombre, l.palabras !== null ? el('span', { class: 'tema-cuenta' }, ' (' + l.palabras + ')') : null),
                el('span', { class: 'tema-check', 'aria-hidden': 'true' })),
            l.descripcion ? el('span', { class: 'tema-desc' }, l.descripcion) : null))));
    return rejilla;
}

function temasMarcados(contenedor) {
    return [...contenedor.querySelectorAll('input[type=checkbox]:checked')].map(c => c.value);
}

function nombresDeTemas(ids) {
    const nombres = ids.map(id => (listas.find(l => l.id === id) || {}).nombre).filter(Boolean);
    return nombres.length ? nombres : ['General'];
}

// Los temas de la partida en una línea; si se pueden cambiar, se despliega con las casillas
function bloqueTemas({ temas, nombres, editable, alCambiar }) {
    const resumen = [el('span', { class: 'etiqueta' }, nombres.length > 1 ? 'Temas' : 'Tema'), el('strong', {}, enumerar(nombres))];
    if (!editable || !listas.length) return el('div', { class: 'panel temas-linea' }, resumen);
    const rejilla = rejillaTemas(temas, marcados => {
        if (!marcados.length) {
            avisar('Elige al menos un tema.');
            return false;
        }
        alCambiar(marcados);
        return true;
    });
    return el('details', {
        class: 'desplegable', open: temasAbierto,
        ontoggle: e => { temasAbierto = e.target.open; },
    }, el('summary', {}, resumen), rejilla);
}

// ---------------------------------------------------------------------------
// Varios móviles: sesión y estado

function guardarSesion(codigo, token) {
    sesion = { codigo, token };
    guardarJSON(CLAVE_SESION, sesion);
    history.replaceState(null, '', '?p=' + codigo);
}

// Deja la partida en este móvil sin avisar al servidor y vuelve al inicio
function soltarSesion() {
    clearInterval(temporizador);
    temporizador = null;
    localStorage.removeItem(CLAVE_SESION);
    sesion = null;
    estado = null;
    ultimoJson = '';
    codigoEnlace = null;
    vinoDelMenu = false;
    tapar();
    if (!$('capa').hidden) cerrarCapa();
    history.replaceState(null, '', location.pathname);
    pintarInicio();
}

function entrar(respuesta) {
    guardarSesion(respuesta.codigo, respuesta.token);
    ocultarAviso();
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
        if (avisoFijo) ocultarAviso();
    } catch (e) {
        if (e.status === 404 || e.status === 403) {
            soltarSesion();
            avisar(e.status === 404 ? 'La partida se ha cerrado (por inactividad o porque se fueron todos).' : 'Ya no estás en esta partida.');
        } else {
            mostrarError(e);
        }
    } finally {
        pidiendo = false;
    }
}

function pintar(nuevo) {
    const json = JSON.stringify(nuevo);
    if (json === ultimoJson) return;
    ultimoJson = json;
    const cambio = !estado || estado.fase !== nuevo.fase || estado.ronda !== nuevo.ronda;
    estado = nuevo;
    const pantallas = { sala: pantallaSala, ronda: pantallaRonda, votacion: pantallaVotacion, resultado: pantallaResultado, fin: pantallaFin };
    const pantalla = pantallas[estado.fase]();
    cabecera({ titulo: pantalla.titulo, codigo: ['sala', 'fin'].includes(estado.fase) ? null : estado.codigo, salir: true });
    volcar('partida', pantalla, cambio);
}

function nombreDe(id) {
    const j = estado.jugadores.find(j => j.id === id);
    return j ? j.nombre : '—';
}

function urlPartida() {
    return location.origin + location.pathname + '?p=' + estado.codigo;
}

function chipsJugadores({ quitar = false, esperando = false, compactos = false } = {}) {
    return el('div', { class: 'chips' + (compactos ? ' compactos' : '') }, estado.jugadores.map(j => chip(
        { nombre: j.nombre, anfitrion: j.anfitrion, yo: j.id === estado.yo, fuera: esperando && !j.enRonda },
        quitar && estado.soyAnfitrion && j.id !== estado.yo ? () => quitarJugador(j) : null)));
}

async function quitarJugador(j) {
    if (await preguntar('¿Quitar a ' + j.nombre + ' de la partida?', { si: 'Quitar', peligro: true })) {
        accionPartida('quitar', { id: j.id });
    }
}

function avisoPartida() {
    return estado.aviso ? el('p', { class: 'nota-info' }, estado.aviso) : null;
}

function bloqueTemasPartida() {
    return bloqueTemas({
        temas: estado.temas,
        nombres: estado.temasNombres.length ? estado.temasNombres : ['General'],
        editable: estado.soyAnfitrion,
        alCambiar: temas => accionPartida('temas', { temas }),
    });
}

function qrSvg() {
    try { return QR.svg(urlPartida(), 2); } catch (e) { return null; }
}

function ampliarQR() {
    const svg = qrSvg();
    const qr = el('div', { class: 'qr-grande' });
    if (svg) qr.innerHTML = svg;
    abrirCapa(
        el('span', { class: 'etiqueta' }, 'Código de la partida'),
        el('div', { class: 'codigo-grande' }, formatearCodigo(estado.codigo)),
        svg ? qr : null,
        el('p', { class: 'nota' }, 'Escanead el QR con la cámara del móvil, o pulsad «Unirme a una partida» y escribid el código.'),
        boton('Cerrar', cerrarCapa, 'fantasma peque enfocar'),
    );
}

$('chip-codigo').addEventListener('click', () => { if (estado) ampliarQR(); });

async function compartir() {
    const url = urlPartida();
    if (navigator.share) {
        try {
            await navigator.share({ title: 'El Intruso', text: 'Únete a mi partida de El Intruso', url });
            return;
        } catch (e) {
            if (e.name === 'AbortError') return;
        }
    }
    try {
        await navigator.clipboard.writeText(url);
        avisar('Enlace copiado. Pégalo en el grupo para que entren.', { tipo: 'ok' });
    } catch (e) {
        prompt('Copia este enlace:', url);
    }
}

function pantallaSala() {
    const faltan = estado.minJugadores - estado.jugadores.length;
    const svg = qrSvg();
    const qr = svg ? el('button', { type: 'button', class: 'qr-boton', 'aria-label': 'Ver el QR en grande', onclick: ampliarQR }) : null;
    if (qr) qr.innerHTML = svg;
    return {
        titulo: 'Sala de espera',
        cuerpo: [
            avisoPartida(),
            el('div', { class: 'panel invitar' },
                qr,
                el('div', { class: 'invitar-datos' },
                    el('span', { class: 'etiqueta' }, 'Código'),
                    el('span', { class: 'codigo-grande' }, formatearCodigo(estado.codigo)),
                    el('span', { class: 'nota' }, 'Que escaneen el QR o escriban el código en «Unirme».'),
                    boton('🔗 Compartir', compartir, 'fantasma peque'))),
            bloqueTemasPartida(),
            el('h3', { class: 'seccion' }, 'Jugadores · ' + estado.jugadores.length),
            chipsJugadores({ quitar: true }),
        ],
        acciones: estado.soyAnfitrion
            ? [
                boton('Empezar', () => accionPartida('empezar'), '', { disabled: faltan > 0 }),
                faltan > 0 ? el('p', { class: 'nota centro' }, 'Falta' + (faltan > 1 ? 'n ' : ' ') + plural(faltan, 'jugador', 'jugadores') + ' para empezar.') : null,
            ]
            : espera('Esperando a que ' + estado.anfitrion + ' empiece la partida…'),
    };
}

function claveTarjeta() {
    return 'r' + estado.codigo + '-' + estado.ronda;
}

function pantallaRonda() {
    return {
        titulo: 'Ronda ' + estado.ronda,
        cuerpo: [
            avisoPartida(),
            estado.juego
                ? tarjetaPalabra({ clave: claveTarjeta(), palabra: estado.palabra, intruso: estado.soyIntruso })
                : el('p', { class: 'nota-info' }, 'Esta ronda ya había empezado cuando entraste. Juegas en la siguiente.'),
            estado.empieza ? quienEmpieza(estado.empieza) : null,
            el('p', { class: 'nota centro' }, 'Por turnos, cada uno dice algo sobre la palabra sin decirla.'),
            chipsJugadores({ quitar: true, esperando: true, compactos: true }),
        ],
        acciones: estado.soyAnfitrion
            ? boton('Pasar a votar', () => accionPartida('votacion'), 'rosa')
            : espera('Cuando habléis todos, ' + estado.anfitrion + ' abrirá la votación.'),
    };
}

function pantallaVotacion() {
    const cuerpo = [];
    if (estado.juego) {
        const candidatos = estado.jugadores.filter(j => j.enRonda && j.id !== estado.yo).map(j => ({ clave: j.id, nombre: j.nombre }));
        cuerpo.push(
            el('div', { class: 'pregunta' },
                el('h2', {}, '¿Quién es el intruso?'),
                el('p', { class: 'nota' }, estado.miVoto ? 'Puedes cambiar tu voto hasta que se cierre.' : 'Toca a quien creas que es el intruso.')),
            rejillaVotos(candidatos, estado.miVoto, id => accionPartida('votar', { a: id })),
            tarjetaPalabra({ clave: claveTarjeta(), palabra: estado.palabra, intruso: estado.soyIntruso, compacta: true }),
        );
    } else {
        cuerpo.push(el('p', { class: 'nota-info' }, 'Esta ronda no la juegas: entras en la siguiente.'));
    }
    const pendientes = estado.jugadores.filter(j => j.enRonda && !j.haVotado);
    cuerpo.push(el('div', { class: 'panel progreso-votos' },
        el('strong', {}, 'Han votado ' + estado.votosEmitidos + ' de ' + estado.votantes),
        el('div', { class: 'barra' }, el('span', { style: 'width:' + (estado.votantes ? 100 * estado.votosEmitidos / estado.votantes : 0) + '%' })),
        pendientes.length
            ? el('div', { class: 'faltan chips compactos' }, el('span', { class: 'nota' }, 'Faltan:'), pendientes.map(j => chip(
                { nombre: j.nombre, yo: j.id === estado.yo },
                estado.soyAnfitrion && j.id !== estado.yo ? () => quitarJugador(j) : null)))
            : null));
    return {
        titulo: 'Votación',
        cuerpo,
        acciones: estado.soyAnfitrion ? boton('Ver el resultado ya', () => accionPartida('resultado'), 'fantasma') : null,
    };
}

function marcadorPartida(opciones = {}) {
    return marcador(estado.jugadores.map(j => ({ clave: j.id, nombre: j.nombre, puntos: j.puntos })), { yo: estado.yo, ...opciones });
}

function pantallaResultado() {
    return {
        titulo: 'Resultado',
        cuerpo: [
            bloqueResultado(estado.ultimo, nombreDe),
            el('h3', { class: 'seccion' }, 'Puntos'),
            marcadorPartida({ ganan: estado.ultimo ? estado.ultimo.ganan : [] }),
            estado.soyAnfitrion ? bloqueTemasPartida() : null,
        ],
        acciones: estado.soyAnfitrion
            ? el('div', { class: 'fila' },
                boton('Terminar', terminarPartida, 'fantasma ajustado'),
                boton('Siguiente ronda', () => accionPartida('empezar'), '', { disabled: estado.jugadores.length < estado.minJugadores }))
            : espera('Esperando a que ' + estado.anfitrion + ' empiece la siguiente ronda…'),
    };
}

async function terminarPartida() {
    if (await preguntar('¿Terminar la partida?', { si: 'Terminar', detalle: 'Se verá quién ha ganado.' })) accionPartida('terminar');
}

function pantallaFin() {
    const u = estado.ultimo;
    return {
        titulo: 'Fin de la partida',
        cuerpo: [
            podio(estado.jugadores),
            u ? el('p', { class: 'nota centro' }, 'Última ronda: el intruso era ', el('strong', {}, u.intruso), ' y la palabra, ', el('strong', {}, u.palabra), '.') : null,
            marcadorPartida(),
        ],
        acciones: estado.soyAnfitrion
            ? boton('Jugar otra vez', () => accionPartida('otra'))
            : espera('Si ' + estado.anfitrion + ' quiere, podéis jugar otra vez.'),
    };
}

// ---------------------------------------------------------------------------
// Un solo móvil
//
// local = { fase, jugadores: [{ nombre, puntos }], temas, ronda, usadas, palabra, intruso,
//           empieza, turno, mirando, visto, repaso, eligiendo, seleccion, votos, ultimo }
// Fases: preparar → reparto (cada uno ve su palabra) → debate → votar (de uno en uno, en
// secreto) → resultado → otra ronda o fin. Los jugadores se identifican por su posición.

function leerLocal() {
    const guardado = leerJSON(CLAVE_LOCAL, null);
    return guardado && Array.isArray(guardado.jugadores) && typeof guardado.fase === 'string' ? guardado : null;
}

function guardarLocal() {
    if (local) guardarJSON(CLAVE_LOCAL, local);
}

function temasGuardados() {
    let temas = leerJSON(CLAVE_TEMAS, []);
    if (!Array.isArray(temas)) temas = [];
    if (listas.length) temas = temas.filter(id => listas.some(l => l.id === id));
    return temas.length ? temas : [listas[0] ? listas[0].id : 'general'];
}

function localNuevo() {
    const nombres = leerJSON(CLAVE_NOMBRES_LOCAL, []);
    return {
        fase: 'preparar',
        jugadores: (Array.isArray(nombres) ? nombres : []).filter(n => typeof n === 'string' && n).slice(0, MAX_JUGADORES).map(nombre => ({ nombre, puntos: 0 })),
        temas: temasGuardados(),
        ronda: 0,
        usadas: [],
    };
}

function abrirLocal() {
    if (!local) local = leerLocal() || localNuevo();
    mostrar('local');
    pintarLocal(true);
}

function pintarLocal(animar = false) {
    if (!local) return;
    const pantallas = { preparar: localPreparar, reparto: localReparto, debate: localDebate, votar: localVotar, resultado: localResultado, fin: localFin };
    const pantalla = (pantallas[local.fase] || localPreparar)();
    const preparando = local.fase === 'preparar';
    cabecera({ titulo: pantalla.titulo, atras: preparando ? { texto: 'Menú', accion: volverAlMenu } : null, salir: !preparando });
    volcar('local', pantalla, animar);
}

// Cambia la partida, la guarda y la vuelve a dibujar (con animación si cambia de pantalla)
function cambiarLocal(cambios, animar = true) {
    Object.assign(local, cambios);
    guardarLocal();
    pintarLocal(animar);
}

function nombreLocal(i) {
    const j = local.jugadores[Number(i)];
    return j ? j.nombre : '—';
}

function localPreparar() {
    const n = local.jugadores.length;
    const entrada = el('input', {
        id: 'nuevo-jugador', class: 'entrada', type: 'text', maxlength: LARGO_NOMBRE, placeholder: 'Nombre del jugador',
        autocomplete: 'off', enterkeyhint: 'done', 'aria-label': 'Nombre del jugador',
        onkeydown: e => { if (e.key === 'Enter') anadirJugador(); },
    });
    return {
        titulo: 'Un solo móvil',
        cuerpo: [
            el('p', { class: 'nota' }, 'Escribid vuestros nombres en el orden en que estáis sentados. El móvil irá pasando de mano en mano.'),
            el('div', { class: 'fila' }, entrada, boton('Añadir', anadirJugador, 'turquesa peque ajustado', { disabled: n >= MAX_JUGADORES })),
            el('h3', { class: 'seccion' }, 'Jugadores · ' + n),
            n
                ? el('div', { class: 'chips' }, local.jugadores.map((j, i) => chip({ nombre: j.nombre }, () => {
                    local.jugadores.splice(i, 1);
                    cambiarLocal({}, false);
                })))
                : el('p', { class: 'nota' }, 'Todavía no hay nadie.'),
            bloqueTemasLocal(),
        ],
        acciones: [
            boton('Empezar', () => nuevaRondaLocal(), '', { disabled: n < MIN_JUGADORES }),
            n < MIN_JUGADORES ? el('p', { class: 'nota centro' }, 'Hacen falta al menos ' + MIN_JUGADORES + ' jugadores.') : null,
        ],
    };
}

function anadirJugador() {
    const campo = $('nuevo-jugador');
    const nombre = limpiarNombre(campo.value);
    if (!nombre) {
        campo.focus();
        return;
    }
    if (local.jugadores.length >= MAX_JUGADORES) {
        avisar('Como mucho, ' + MAX_JUGADORES + ' jugadores.');
        return;
    }
    const repetido = local.jugadores.find(j => minusculas(j.nombre) === minusculas(nombre));
    if (repetido) {
        avisar('Ya hay alguien llamado ' + repetido.nombre + '. Usad otro nombre.');
        campo.select();
        return;
    }
    local.jugadores.push({ nombre, puntos: 0 });
    cambiarLocal({}, false);
    $('nuevo-jugador').focus();
}

// Elige la palabra (primero un tema al azar y luego una palabra suya que no haya salido),
// el intruso y quién empieza. Con reiniciar, los puntos vuelven a cero.
async function nuevaRondaLocal(reiniciar = false) {
    if (ocupado) return;
    ocupado = true;
    let respuesta;
    try {
        respuesta = await api('palabras', { temas: local.temas });
    } catch (e) {
        mostrarError(e.red ? 'Sin conexión: hace falta internet para elegir la palabra. Prueba otra vez.' : e);
        return;
    } finally {
        ocupado = false;
    }
    const listasRonda = Object.values(respuesta.listas || {}).filter(l => Array.isArray(l) && l.length);
    if (!listasRonda.length) {
        avisar('No hay palabras para esos temas.');
        return;
    }
    const lista = listasRonda[azar(listasRonda.length)];
    let usadas = Array.isArray(local.usadas) ? local.usadas : [];
    let libres = lista.filter(p => !usadas.includes(p));
    if (!libres.length) {      // ya han salido todas las de este tema: vuelven a valer
        usadas = usadas.filter(p => !lista.includes(p));
        libres = lista;
    }
    const palabra = libres[azar(libres.length)];
    const n = local.jugadores.length;
    const intruso = azar(n);
    const otros = local.jugadores.map((j, i) => i).filter(i => i !== intruso);
    if (reiniciar) local.jugadores.forEach(j => { j.puntos = 0; });
    guardarJSON(CLAVE_NOMBRES_LOCAL, local.jugadores.map(j => j.nombre));
    tapar();
    cambiarLocal({
        fase: 'reparto', ronda: reiniciar ? 1 : (local.ronda || 0) + 1, usadas: [...usadas, palabra],
        palabra, intruso, empieza: otros[azar(otros.length)],
        turno: 0, mirando: false, visto: false, repaso: null, eligiendo: false, seleccion: null, votos: {}, ultimo: null,
    });
}

// Pantalla para pasar el móvil a alguien
function pasarMovil({ titulo, texto, nombre, detalle = null, progreso = null, alPulsar, cancelar = null }) {
    const principal = boton('Soy ' + nombre, alPulsar, 'rosa');
    return {
        titulo,
        cuerpo: el('div', { class: 'turno centrado' },
            progreso ? puntosProgreso(...progreso) : null,
            el('p', { class: 'turno-texto' }, texto),
            avatar(nombre, 104),
            el('div', { class: 'turno-nombre' }, nombre),
            detalle ? el('p', { class: 'nota' }, detalle) : null),
        acciones: cancelar ? el('div', { class: 'fila' }, boton('Cancelar', cancelar, 'fantasma ajustado'), principal) : principal,
    };
}

// La tarjeta de un jugador con un solo móvil
function tarjetaLocal(i, alRevelar = null) {
    return tarjetaPalabra({ clave: 'l' + local.ronda + '-' + i, palabra: local.palabra, intruso: local.intruso === i, alRevelar });
}

function localReparto() {
    const i = local.turno;
    const j = local.jugadores[i];
    const siguiente = local.jugadores[i + 1];
    const titulo = 'Ronda ' + local.ronda;
    if (!local.mirando) {
        return pasarMovil({
            titulo, texto: 'Pásale el móvil a', nombre: j.nombre, detalle: 'Que nadie más mire la pantalla.',
            progreso: [i, local.jugadores.length],
            alPulsar: () => cambiarLocal({ mirando: true, visto: false }),
        });
    }
    return {
        titulo,
        cuerpo: [
            el('div', { class: 'quien' }, avatar(j.nombre, 36), el('span', {}, j.nombre + ', esta es tu palabra')),
            tarjetaLocal(i, () => { if (!local.visto) cambiarLocal({ visto: true }, false); }),
            el('p', { class: 'nota centro' }, local.visto ? 'Puedes volver a mirarla. Cuando la tengas, pasa el móvil.' : 'Toca la tarjeta para verla. Se tapa sola a los 3 segundos.'),
        ],
        acciones: boton(siguiente ? 'Ya está, pasar a ' + siguiente.nombre : 'Ya está, ¡a jugar!', () => {
            tapar();
            if (siguiente) cambiarLocal({ turno: i + 1, mirando: false, visto: false });
            else cambiarLocal({ fase: 'debate', mirando: false, visto: false, repaso: null, eligiendo: false });
        }, 'rosa', { disabled: !local.visto }),
    };
}

function localDebate() {
    const titulo = 'Ronda ' + local.ronda;
    if (local.repaso !== null && local.repaso !== undefined && local.jugadores[local.repaso]) return localRepaso(titulo);
    const empieza = nombreLocal(local.empieza);
    return {
        titulo,
        cuerpo: [
            el('div', { class: 'turno centrado' },
                el('span', { class: 'pildora' }, 'Empieza hablando'),
                avatar(empieza, 96),
                el('div', { class: 'turno-nombre' }, empieza),
                el('p', { class: 'nota' }, 'Por turnos, siguiendo el círculo, cada uno dice algo sobre la palabra sin decirla. Podéis dar varias vueltas antes de votar.')),
            local.eligiendo
                ? el('div', { class: 'panel' },
                    el('p', { class: 'etiqueta' }, '¿Quién quiere volver a verla?'),
                    el('div', { class: 'chips' }, local.jugadores.map((j, i) => el('button', {
                        type: 'button', class: 'chip', onclick: () => cambiarLocal({ repaso: i, mirando: false, eligiendo: false }),
                    }, avatar(j.nombre), el('span', { class: 'chip-nombre' }, j.nombre)))))
                : boton('🔁 Alguien quiere volver a ver su palabra', () => cambiarLocal({ eligiendo: true }, false), 'fantasma peque'),
        ],
        acciones: local.eligiendo
            ? boton('Cancelar', () => cambiarLocal({ eligiendo: false }, false), 'fantasma')
            : boton('Pasar a votar', () => cambiarLocal({ fase: 'votar', turno: 0, mirando: false, seleccion: null, votos: {} }), 'rosa'),
    };
}

// Alguien vuelve a mirar su palabra durante el debate
function localRepaso(titulo) {
    const i = local.repaso;
    const j = local.jugadores[i];
    const volver = () => {
        tapar();
        cambiarLocal({ repaso: null, mirando: false });
    };
    if (!local.mirando) {
        return pasarMovil({ titulo, texto: 'Pásale el móvil a', nombre: j.nombre, detalle: 'Que nadie más mire la pantalla.', alPulsar: () => cambiarLocal({ mirando: true }), cancelar: volver });
    }
    return {
        titulo,
        cuerpo: [
            el('div', { class: 'quien' }, avatar(j.nombre, 36), el('span', {}, j.nombre + ', esta es tu palabra')),
            tarjetaLocal(i),
            el('p', { class: 'nota centro' }, 'Toca la tarjeta para verla. Se tapa sola a los 3 segundos.'),
        ],
        acciones: boton('Ya está, seguir jugando', volver, 'rosa'),
    };
}

function localVotar() {
    const i = local.turno;
    const j = local.jugadores[i];
    if (!local.mirando) {
        return pasarMovil({
            titulo: 'Votación', texto: 'Para votar, pásale el móvil a', nombre: j.nombre, detalle: 'El voto es secreto.',
            progreso: [i, local.jugadores.length],
            alPulsar: () => cambiarLocal({ mirando: true, seleccion: null }),
        });
    }
    const candidatos = local.jugadores.map((c, k) => ({ clave: String(k), nombre: c.nombre })).filter(c => c.clave !== String(i));
    const elegido = local.seleccion === null || local.seleccion === undefined ? null : String(local.seleccion);
    return {
        titulo: 'Votación',
        cuerpo: [
            el('div', { class: 'pregunta' },
                el('h2', {}, j.nombre + ', ¿quién es el intruso?'),
                el('p', { class: 'nota' }, 'Elige y confirma. Nadie verá tu voto.')),
            rejillaVotos(candidatos, elegido, clave => cambiarLocal({ seleccion: clave }, false)),
        ],
        acciones: boton(elegido !== null ? 'Votar a ' + nombreLocal(elegido) : 'Elige a alguien', () => {
            local.votos[i] = Number(elegido);
            if (i + 1 < local.jugadores.length) cambiarLocal({ turno: i + 1, mirando: false, seleccion: null });
            else cerrarRondaLocal();
        }, 'rosa', { disabled: elegido === null }),
    };
}

// Cuenta los votos y reparte los puntos, igual que con varios móviles: si pillan al intruso
// (el más votado, sin empate), cada uno que le votó gana 1 punto; si no, el intruso gana 2.
function cerrarRondaLocal() {
    const recuento = {};
    for (const votado of Object.values(local.votos)) recuento[votado] = (recuento[votado] || 0) + 1;
    const maximo = Math.max(0, ...Object.values(recuento));
    const masVotados = Object.keys(recuento).filter(k => recuento[k] === maximo);
    const pillado = maximo > 0 && masVotados.length === 1 && Number(masVotados[0]) === local.intruso;
    const ganan = pillado
        ? Object.keys(local.votos).filter(v => local.votos[v] === local.intruso).map(Number)
        : [local.intruso];
    const puntos = pillado ? 1 : 2;
    for (const g of ganan) local.jugadores[g].puntos += puntos;
    cambiarLocal({
        fase: 'resultado', mirando: false, seleccion: null,
        ultimo: { palabra: local.palabra, intruso: nombreLocal(local.intruso), pillado, votos: recuento, ganan: ganan.map(String), puntos },
    });
}

// Los temas, en una línea que se despliega para cambiarlos
function bloqueTemasLocal() {
    return bloqueTemas({
        temas: local.temas, nombres: nombresDeTemas(local.temas), editable: true,
        alCambiar: temas => {
            guardarJSON(CLAVE_TEMAS, temas);
            cambiarLocal({ temas }, false);
        },
    });
}

function marcadorLocal(ganan = []) {
    return marcador(local.jugadores.map((j, i) => ({ clave: String(i), nombre: j.nombre, puntos: j.puntos })), { ganan });
}

function localResultado() {
    return {
        titulo: 'Resultado',
        cuerpo: [
            bloqueResultado(local.ultimo, nombreLocal),
            el('h3', { class: 'seccion' }, 'Puntos'),
            marcadorLocal(local.ultimo ? local.ultimo.ganan : []),
            bloqueTemasLocal(),
        ],
        acciones: el('div', { class: 'fila' },
            boton('Terminar', async () => {
                if (await preguntar('¿Terminar la partida?', { si: 'Terminar', detalle: 'Se verá quién ha ganado.' })) cambiarLocal({ fase: 'fin' });
            }, 'fantasma ajustado'),
            boton('Siguiente ronda', () => nuevaRondaLocal())),
    };
}

function localFin() {
    return {
        titulo: 'Fin de la partida',
        cuerpo: [podio(local.jugadores), marcadorLocal()],
        acciones: el('div', { class: 'fila' },
            boton('Cambiar jugadores', () => {
                local.jugadores.forEach(j => { j.puntos = 0; });
                cambiarLocal({ fase: 'preparar', ronda: 0 });
            }, 'fantasma ajustado'),
            boton('Jugar otra vez', () => nuevaRondaLocal(true))),
    };
}

async function salirDeLocal() {
    const confirmado = await preguntar('¿Salir de la partida?', {
        si: 'Salir', peligro: true, detalle: 'Se perderán los puntos. Los nombres se quedan guardados para la próxima vez.',
    });
    if (!confirmado) return;
    tapar();
    local = null;
    localStorage.removeItem(CLAVE_LOCAL);
    volverAlMenu();
}

// ---------------------------------------------------------------------------
// Inicio: menú, crear, unirse, entrada por enlace e instrucciones

const TITULOS = { crear: 'Crear partida', unirse: 'Unirme a una partida', instrucciones: 'Cómo se juega' };

// Pantalla de inicio según la dirección: ?p=código (enlace o QR) o #crear, #unirse,
// #instrucciones, #un-movil
function pintarInicio() {
    if (sesion) return;
    if (codigoEnlace) {
        $('codigo-enlace').textContent = formatearCodigo(codigoEnlace);
        mostrar('enlace', { titulo: 'Unirme a la partida', atras: { texto: 'Cancelar', accion: cancelarEnlace } });
        enfocarSiVacio('nombre-enlace');
        return;
    }
    const pantalla = location.hash.slice(1);
    if (pantalla === 'un-movil') {
        abrirLocal();
        return;
    }
    if (!TITULOS[pantalla]) {
        const guardada = local || leerLocal();
        $('texto-local').textContent = guardada && guardada.fase !== 'preparar' ? 'Seguir con un solo móvil' : 'Jugar con un solo móvil';
        mostrar('menu');
        return;
    }
    mostrar(pantalla, { titulo: TITULOS[pantalla], atras: { texto: 'Volver', accion: volverAlMenu } });
    $(pantalla).querySelector('.cuerpo').scrollTop = 0;
    if (pantalla === 'crear') enfocarSiVacio('nombre-crear');
    if (pantalla === 'unirse') enfocarSiVacio('nombre-unirse', 'codigo');
}

function enfocarSiVacio(campo, siguiente) {
    if (!$(campo).value) $(campo).focus();
    else if (siguiente) $(siguiente).focus();
}

function volverAlMenu() {
    ocultarAviso();
    if (vinoDelMenu) {
        vinoDelMenu = false;
        history.back();
    } else {
        history.replaceState(null, '', location.pathname);
        pintarInicio();
    }
}

function cancelarEnlace() {
    codigoEnlace = null;
    ocultarAviso();
    history.replaceState(null, '', location.pathname);
    pintarInicio();
}

window.addEventListener('hashchange', () => {
    if (sesion) return;
    vinoDelMenu = !$('menu').hidden && location.hash !== '';
    tapar();
    pintarInicio();
});

$('cancelar-enlace').addEventListener('click', cancelarEnlace);

$('salir').addEventListener('click', async () => {
    if (sesion) {
        if (!(await preguntar('¿Salir de la partida?', { si: 'Salir', peligro: true }))) return;
        if (!sesion) return;
        const { codigo, token } = sesion;
        soltarSesion();
        ocultarAviso();
        try { await api('salir', { codigo, token }); } catch (e) { /* ya no importa */ }
    } else if (local) {
        salirDeLocal();
    }
});

function leerNombre(campo) {
    const nombre = limpiarNombre($(campo).value);
    if (!nombre) {
        avisar('Escribe tu nombre.');
        $(campo).focus();
        return null;
    }
    localStorage.setItem(CLAVE_NOMBRE, nombre);
    for (const otro of ['nombre-crear', 'nombre-unirse', 'nombre-enlace']) $(otro).value = nombre;
    return nombre;
}

// Ejecuta la petición con el botón desactivado y entra en la partida si sale bien
async function enviar(idBoton, peticion) {
    $(idBoton).disabled = true;
    try {
        entrar(await peticion());
    } catch (e) {
        mostrarError(e);
    } finally {
        $(idBoton).disabled = false;
    }
}

function crear() {
    const nombre = leerNombre('nombre-crear');
    if (!nombre) return;
    const temas = temasMarcados($('temas-crear'));
    if (!temas.length) {
        avisar('Elige al menos un tema.');
        return;
    }
    guardarJSON(CLAVE_TEMAS, temas);
    enviar('crear-btn', () => api('crear', { nombre, temas }));
}

function unirse() {
    const nombre = leerNombre('nombre-unirse');
    if (!nombre) return;
    const codigo = $('codigo').value.replace(/\D/g, '');
    if (codigo.length !== CIFRAS) {
        avisar('El código son ' + CIFRAS + ' números.');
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

// Temas para las casillas: se marcan los que se eligieron la última vez (o la general)
async function cargarTemas() {
    try {
        listas = (await api('listas')).listas || [];
    } catch (e) {
        return;   // sin lista, se juega con la general
    }
    $('temas-crear').replaceChildren(rejillaTemas(temasGuardados(), marcados => {
        if (marcados.length) return true;
        avisar('Elige al menos un tema.');
        return false;
    }));
    if (local) {
        local.temas = local.temas.filter(id => listas.some(l => l.id === id));
        if (!local.temas.length) local.temas = temasGuardados();
        if (!$('local').hidden) pintarLocal();
    }
    if (estado) {
        ultimoJson = '';
        pintar(estado);
    }
}

// Al cargar: volver a la partida guardada, o preparar la unión con el código del enlace
(async function arrancar() {
    const nombre = localStorage.getItem(CLAVE_NOMBRE) || '';
    for (const campo of ['nombre-crear', 'nombre-unirse', 'nombre-enlace']) $(campo).value = nombre;
    cargarTemas();

    const codigoUrl = (new URLSearchParams(location.search).get('p') || '').replace(/\D/g, '');
    const guardada = leerJSON(CLAVE_SESION, null);
    const valida = guardada && /^\d+$/.test(guardada.codigo) && guardada.codigo.length === CIFRAS && guardada.token;

    if (valida && (!codigoUrl || codigoUrl === guardada.codigo)) {
        sesion = guardada;
        try {
            const actual = await api('estado', sesion);
            entrar({ codigo: sesion.codigo, token: sesion.token, estado: actual });
            return;
        } catch (e) {
            soltarSesion();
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
