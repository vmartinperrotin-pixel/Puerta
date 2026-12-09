// Lógica pura del intercambio: sin Firebase ni DOM, para poder probarla aparte.

export const OPCIONES = ['carbon', 'papel', 'tijeras'];

export const NOMBRE_OPCION = {
  carbon: 'Carbón',
  papel: 'Papel de regalo',
  tijeras: 'Tijeras'
};

// Carbón aplasta tijeras, papel de regalo envuelve carbón, tijeras cortan papel.
export function gana(x, y) {
  return (x === 'carbon' && y === 'tijeras')
    || (x === 'papel' && y === 'carbon')
    || (x === 'tijeras' && y === 'papel');
}

// 0 si gana el primero, 1 si gana el segundo, -1 si empatan.
export function resultadoRonda(ea, eb) {
  if (gana(ea, eb)) return 0;
  if (gana(eb, ea)) return 1;
  return -1;
}

export const PUNTOS_PARA_GANAR = 2; // al mejor de 3

// Sorteo: baraja y cierra un único círculo (cada uno regala al siguiente).
// Así nadie se regala a sí mismo y no hay parejas que se regalen mutuamente.
export function sortear(ids, azar = Math.random) {
  if (ids.length < 3) throw new Error('Hacen falta al menos 3 participantes');
  const orden = [...ids];
  for (let i = orden.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [orden[i], orden[j]] = [orden[j], orden[i]];
  }
  const regalaA = {};
  orden.forEach((id, i) => { regalaA[id] = orden[(i + 1) % orden.length]; });
  return regalaA;
}

const ALFABETO = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function token(largo = 24) {
  const bytes = new Uint8Array(largo);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => ALFABETO[b % ALFABETO.length]).join('');
}

export async function hashClave(clave) {
  const datos = new TextEncoder().encode('intercambio-navidad:' + clave);
  const huella = await crypto.subtle.digest('SHA-256', datos);
  return Array.from(new Uint8Array(huella), b => b.toString(16).padStart(2, '0')).join('');
}

// Código del enlace personal: "<pid>.<token>"
export function leerCodigo(texto) {
  const limpio = String(texto || '').trim().replace(/^.*#c=/, '');
  const m = limpio.match(/^([A-Za-z0-9]{10,40})\.([A-Za-z0-9]{20,64})$/);
  return m ? { pid: m[1], t: m[2] } : null;
}
