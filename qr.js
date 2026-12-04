// qr.js: generador de códigos QR mínimo, sin librerías externas.
// Modo byte (UTF-8), corrección de errores nivel M, versiones 1 a 6 (hasta 106 bytes),
// suficiente para la URL de una partida. Uso: QR.svg("https://...") devuelve un <svg>.
const QR = (() => {
    // Por versión: [bloques, bytes de datos por bloque, bytes de corrección por bloque] (nivel M)
    const BLOQUES = [null, [1, 16, 10], [1, 28, 16], [1, 44, 26], [2, 32, 18], [2, 43, 24], [4, 27, 16]];
    // Centro del patrón de alineación (versiones 2 a 6 tienen uno solo)
    const ALINEACION = [null, null, 18, 22, 26, 30, 34];
    const MASCARAS = [
        (x, y) => (x + y) % 2 === 0,
        (x, y) => y % 2 === 0,
        (x, y) => x % 3 === 0,
        (x, y) => (x + y) % 3 === 0,
        (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
        (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
        (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0,
        (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
    ];

    // Aritmética en GF(256) y Reed-Solomon
    function gfMul(x, y) {
        let z = 0;
        for (let i = 7; i >= 0; i--) {
            z = (z << 1) ^ ((z >>> 7) * 0x11D);
            z ^= ((y >>> i) & 1) * x;
        }
        return z;
    }

    function divisorRS(grado) {
        const r = new Array(grado).fill(0);
        r[grado - 1] = 1;
        let raiz = 1;
        for (let i = 0; i < grado; i++) {
            for (let j = 0; j < grado; j++) {
                r[j] = gfMul(r[j], raiz);
                if (j + 1 < grado) r[j] ^= r[j + 1];
            }
            raiz = gfMul(raiz, 0x02);
        }
        return r;
    }

    function restoRS(datos, divisor) {
        const r = divisor.map(() => 0);
        for (const b of datos) {
            const factor = b ^ r.shift();
            r.push(0);
            divisor.forEach((c, i) => { r[i] ^= gfMul(c, factor); });
        }
        return r;
    }

    // Bytes finales (datos y corrección, intercalados por bloques)
    function codewords(bytes, version) {
        const [nb, nd, ne] = BLOQUES[version];
        const capacidad = nb * nd * 8;
        const bits = [];
        const poner = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
        poner(0b0100, 4);              // modo byte
        poner(bytes.length, 8);        // longitud
        bytes.forEach(b => poner(b, 8));
        poner(0, Math.min(4, capacidad - bits.length));   // terminador
        poner(0, (8 - bits.length % 8) % 8);
        for (let relleno = 0xEC; bits.length < capacidad; relleno ^= 0xEC ^ 0x11) poner(relleno, 8);

        const datos = [];
        for (let i = 0; i < bits.length; i += 8) datos.push(parseInt(bits.slice(i, i + 8).join(''), 2));

        const divisor = divisorRS(ne);
        const bloques = [];
        for (let b = 0; b < nb; b++) {
            const d = datos.slice(b * nd, (b + 1) * nd);
            bloques.push([d, restoRS(d, divisor)]);
        }
        const final = [];
        for (let i = 0; i < nd; i++) bloques.forEach(([d]) => final.push(d[i]));
        for (let i = 0; i < ne; i++) bloques.forEach(([, e]) => final.push(e[i]));
        return final;
    }

    function matriz(texto) {
        const bytes = Array.from(new TextEncoder().encode(texto));
        let version = 1;
        while (version <= 6 && bytes.length > (BLOQUES[version][0] * BLOQUES[version][1] * 8 - 12) >> 3) version++;
        if (version > 6) throw new Error('Texto demasiado largo para el QR');

        const n = version * 4 + 17;
        const m = Array.from({ length: n }, () => new Array(n).fill(false));
        const fijo = Array.from({ length: n }, () => new Array(n).fill(false));
        const set = (x, y, oscuro) => { m[y][x] = oscuro; fijo[y][x] = true; };

        // Patrones de sincronización
        for (let i = 0; i < n; i++) {
            set(6, i, i % 2 === 0);
            set(i, 6, i % 2 === 0);
        }
        // Patrones de posición (las tres esquinas), con su separador blanco
        const posicion = (cx, cy) => {
            for (let dy = -4; dy <= 4; dy++) {
                for (let dx = -4; dx <= 4; dx++) {
                    const x = cx + dx, y = cy + dy;
                    if (x < 0 || y < 0 || x >= n || y >= n) continue;
                    const d = Math.max(Math.abs(dx), Math.abs(dy));
                    set(x, y, d !== 2 && d !== 4);
                }
            }
        };
        posicion(3, 3);
        posicion(n - 4, 3);
        posicion(3, n - 4);
        // Patrón de alineación
        const c = ALINEACION[version];
        if (c) {
            for (let dy = -2; dy <= 2; dy++) {
                for (let dx = -2; dx <= 2; dx++) set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
            }
        }
        // Información de formato (nivel M = 00) y su máscara
        const formato = (mascara) => {
            const dato = (0b00 << 3) | mascara;
            let r = dato;
            for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
            const b = ((dato << 10) | r) ^ 0x5412;
            const bit = i => ((b >>> i) & 1) === 1;
            for (let i = 0; i <= 5; i++) set(8, i, bit(i));
            set(8, 7, bit(6));
            set(8, 8, bit(7));
            set(7, 8, bit(8));
            for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
            for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
            for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
            set(8, n - 8, true);   // módulo oscuro fijo
        };
        formato(0);   // reserva su sitio antes de colocar los datos

        // Datos, en zigzag desde la esquina inferior derecha
        const final = codewords(bytes, version);
        let i = 0;
        for (let derecha = n - 1; derecha >= 1; derecha -= 2) {
            if (derecha === 6) derecha = 5;
            for (let v = 0; v < n; v++) {
                for (let j = 0; j < 2; j++) {
                    const x = derecha - j;
                    const subiendo = ((derecha + 1) & 2) === 0;
                    const y = subiendo ? n - 1 - v : v;
                    if (!fijo[y][x] && i < final.length * 8) {
                        m[y][x] = ((final[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
                        i++;
                    }
                }
            }
        }

        // Elegir la máscara con menos penalización
        const aplicar = k => {
            for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fijo[y][x] && MASCARAS[k](x, y)) m[y][x] = !m[y][x];
        };
        let mejor = 0, menor = Infinity;
        for (let k = 0; k < 8; k++) {
            aplicar(k);
            formato(k);
            const p = penalizacion(m);
            if (p < menor) { menor = p; mejor = k; }
            aplicar(k);   // deshacer (es un XOR)
        }
        aplicar(mejor);
        formato(mejor);
        return m;
    }

    function penalizacion(m) {
        const n = m.length;
        let p = 0, oscuros = 0;
        const fila = (y, x) => m[y][x], columna = (x, y) => m[y][x];
        const patron = [true, false, true, true, true, false, true];
        for (const leer of [fila, columna]) {
            for (let a = 0; a < n; a++) {
                let racha = 1;
                for (let b = 1; b <= n; b++) {
                    if (b < n && leer(a, b) === leer(a, b - 1)) { racha++; continue; }
                    if (racha >= 5) p += 3 + (racha - 5);
                    racha = 1;
                }
                // Patrón parecido al de posición (1:1:3:1:1) con 4 blancos a un lado
                for (let b = 0; b + 7 <= n; b++) {
                    if (!patron.every((v, k) => leer(a, b + k) === v)) continue;
                    const blancos = (desde, hasta) => {
                        for (let k = desde; k < hasta; k++) if (k >= 0 && k < n && leer(a, k)) return false;
                        return true;
                    };
                    if (blancos(b - 4, b) || blancos(b + 7, b + 11)) p += 40;
                }
            }
        }
        for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
                if (m[y][x]) oscuros++;
                if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
            }
        }
        const total = n * n;
        p += Math.max(0, Math.ceil(Math.abs(oscuros * 20 - total * 10) / total) - 1) * 10;
        return p;
    }

    function svg(texto, margen = 4) {
        const m = matriz(texto);
        const t = m.length + margen * 2;
        let d = '';
        m.forEach((filas, y) => filas.forEach((oscuro, x) => {
            if (oscuro) d += `M${x + margen},${y + margen}h1v1h-1z`;
        }));
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${t} ${t}" shape-rendering="crispEdges" role="img" aria-label="Código QR"><rect width="${t}" height="${t}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
    }

    return { matriz, svg };
})();
