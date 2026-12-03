# 🎄 Poké-Cámara Navideña

Página interactiva para la puerta navideña con tema Pokémon.
Los jueces escanean un QR, **activan la cámara del celular** y, cuando apuntan a los
adornos de la puerta, **aparece un Pokémon navideño flotando encima** del adorno. Lo atrapan
con una Pokébola, se guarda en su Pokédex y, al completarla, reciben una **medalla con su nombre**.

## ¿Cómo funciona?

1. En la puerta hay un **QR grande** ("¡Escanéame!") que abre la página.
2. Escondidos en los adornos hay **QR pequeños**, uno por Pokémon.
3. Con la Poké-Cámara, al apuntar a un QR pequeño, el Pokémon aparece encima, con sonido y vibración.
4. Lo atrapan con la Pokébola (animación + confeti) y se registra en la Pokédex.
5. Con todos los Pokémon atrapados reciben la **Medalla Navideña** con su nombre.

Si alguien no quiere dar permiso a la cámara, también puede escanear los QR pequeños con la
cámara normal del celular: se abre la página y el Pokémon aparece igual.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `js/config.js` | ✏️ **El único que tienen que editar**: nombre del salón, Pokémon, textos y pistas |
| `img/` | Aquí van sus dibujos de cada Pokémon (opcional) |
| `imprimir.html` | Genera los QR para imprimir |
| `index.html`, `css/`, `js/app.js` | La página (no hace falta tocarlos) |

## Pasos para dejarla lista

### 1. Personalizar
Abre `js/config.js` y cambia:
- `salon`: el nombre de su grupo (por ejemplo `"5°B"`)
- Los Pokémon: nombre, descripción, pista, color
- `mensajeFinal`: el mensaje que aparece con la medalla

### 2. (Opcional, pero se ve mucho mejor) Poner sus dibujos
Dibujen o fotografíen a cada Pokémon como está en la puerta, guarden la imagen en `img/`
(por ejemplo `img/pikachu.png`, de preferencia con fondo transparente) y en `config.js` pongan
`imagen: "img/pikachu.png"`. Si no hay imagen, se usa el emoji.

> Hacer sus propios dibujos es más original (lo que califican los jueces) y evita usar
> imágenes oficiales con derechos de autor.

### 3. Publicar la página (tiene que ser **https** para que funcione la cámara)
**Opción A: GitHub Pages (gratis)**
1. El repositorio tiene que ser **público** (Settings → General → Change visibility), o
   tener GitHub Pro.
2. Settings → Pages → *Deploy from a branch* → elige la rama y la carpeta `/ (root)` → Save.
3. En 1 o 2 minutos la página queda en `https://<usuario>.github.io/Puerta/`.

**Opción B: Netlify Drop**: entra a app.netlify.com/drop y arrastra la carpeta del proyecto.

### 4. Imprimir los QR
Abre `https://<tu-página>/imprimir.html`, confirma la dirección, elige el tamaño e imprime.
- QR grande: en un lugar visible, a la altura de los ojos.
- QR pequeños: dentro de los adornos (regalos, esferas, el gorro de Santa…).

### 5. Probar antes del concurso
Prueben con **varios celulares** (Android y iPhone), en la puerta y con la luz del pasillo.

## Consejos para que los QR se lean bien
- No los forren con plástico brillante ni enmicados: el reflejo impide leerlos.
- Que queden **planos** (no en superficies curvas) y sin arrugas.
- Mantengan el borde blanco alrededor del QR y no lo tapen.
- Pueden decorar **alrededor** del QR (un marco de regalo, de esfera o de Pokébola).
- Tamaño recomendado: 7 cm. Si los jueces van a estar lejos, usen 10 cm.

## Probar en la computadora
```bash
python3 -m http.server 8080
```
Abre `http://localhost:8080` (la cámara funciona en `localhost`). En `imprimir.html` puedes
mostrar los QR en la pantalla y apuntarles con la Poké-Cámara del celular (una vez publicada).

---
Librerías incluidas: [jsQR](https://github.com/cozmo/jsQR) (Apache-2.0) para leer los QR y
[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT) para crearlos.
Proyecto escolar hecho por fans, sin relación oficial con Pokémon, Nintendo ni Game Freak.
