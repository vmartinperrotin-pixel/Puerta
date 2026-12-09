# 🎄 Poké-Cámara Navideña

Página interactiva para la puerta navideña con tema Pokémon: **"Misión: Salvar la Navidad"**.

## La experiencia de los jueces

0. **La entrada**: aparece una Pokébola con gorro de Santa. Al tocarla se menea, se carga de energía,
   se abre con un rayo de luz y los Pokémon "escapan" por la pantalla. Ahí empieza todo.
   (Solo sale la primera vez; tiene botón de *Saltar*. Si llegan escaneando una esfera, sale una versión corta.)
1. **La historia**: los Pokémon navideños se escondieron en la puerta y sin ellos no hay Navidad.
2. **Poké-Cámara**: escanean el QR grande, activan la cámara y apuntan a las **esferas navideñas**
   de la puerta. Sobre cada esfera aparece primero una **silueta: "¿Quién es ese Pokémon?"**
   y luego se revela a color, flotando, con sonido y vibración.
3. **¡Atrápalo!**: **lanzan la Pokébola con el dedo**: la deslizan hacia arriba, apuntando al Pokémon.
   Si el tiro es flojo o chueco, falla y el Pokémon se burla o lo esquiva. Un aro de color se va
   cerrando sobre el Pokémon: si le atinan cuando el aro está chiquito sale **"¡Excelente!"** y es
   **captura crítica** (se menea una sola vez). Si les cuesta (2 fallos o 10 segundos sin lanzar),
   aparece el botón *Lanzar por mí*.
   Al atraparlo, **la Pokédex lee en voz alta** la ficha del Pokémon, como en la serie.
4. **⭐ El legendario**: al atrapar a los 6, la puerta "tiembla". Vuelven al **QR grande** y aparece
   **Articuno gigante** en medio de una ventisca. Lo atrapan con una **Master Ball**: *"¡Salvaste la Navidad!"*
5. **🏆 Salón de la Fama**: al escribir su nombre, cada Pokémon sale bajo un reflector y se
   forma el equipo completo con el legendario arriba y el nombre del juez.
6. **Medalla** que gira (con el legendario atrás) y certificado: *Maestro Pokémon Legendario*.
7. **📸 Foto recuerdo**: una selfie con todos sus Pokémon posando alrededor como stickers,
   marco de bastón de caramelo, luces, su nombre y el nombre del salón, lista para guardar o compartir.

En la portada, los Pokémon giran alrededor de la Pokébola: los que faltan se ven como silueta.
La Pokédex muestra cartas coleccionables con marco dorado y brillo holográfico que se inclinan al tocarlas.

Detalles extra: sonido con mezcla y eco (como de consola), ícono propio para guardar la página
en la pantalla de inicio del celular y una imagen de vista previa al compartir el enlace por WhatsApp.

Si alguien no quiere dar permiso a la cámara, también puede escanear las esferas con la cámara
normal del celular: se abre la página y el Pokémon aparece igual.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `js/config.js` | ✏️ **El único que tienen que editar**: nombre del salón, Pokémon, textos y pistas |
| `img/` | Las imágenes de cada Pokémon (fondo transparente, `.webp`), los íconos y la vista previa `og.jpg` |
| `manifest.webmanifest` | Nombre e ícono cuando guardan la página en la pantalla de inicio |
| `imprimir.html` | Genera el QR grande y las esferas navideñas con QR para imprimir |
| `index.html`, `css/`, `js/app.js` | La página (no hace falta tocarlos) |

## Pasos para dejarla lista

### 1. Personalizar
Abre `js/config.js` y cambia:
- `salon`: el nombre de su grupo (por ejemplo `"5°B"`)
- `historia`: la historia de la portada
- Los Pokémon: nombre, descripción, pista, color
- `legendario`: el Pokémon legendario del final (o `null` si no lo quieren)
- `mensajeFinal`: el mensaje que aparece con la medalla

### 2. Imágenes de los Pokémon
Cada Pokémon tiene su imagen en `img/` (por ejemplo `img/pikachu.webp`) y en `config.js`
aparece como `imagen: "img/pikachu.webp"`. Para cambiar una, reemplacen el archivo por otro con
**fondo transparente** (`.png` o `.webp`) y actualicen esa línea. Si `imagen` queda vacía, se usa el emoji.
Las imágenes actuales están preparadas para verse parejas: lienzo cuadrado de 768 px, el Pokémon
centrado y con los pies casi en el borde de abajo. Si cambian una, traten de que siga esa forma.

> La página es pública: es un proyecto escolar sin fines de lucro y el pie de página aclara
> que Pokémon pertenece a Nintendo, Creatures y Game Freak. Si usan dibujos de otros artistas,
> pueden agregar su nombre en ese mismo pie.

### 3. Publicar la página (tiene que ser **https** para que funcione la cámara)
**Opción A: GitHub Pages (gratis)**
1. El repositorio tiene que ser **público** (Settings → General → Change visibility), o
   tener GitHub Pro.
2. Settings → Pages → *Deploy from a branch* → elige la rama y la carpeta `/ (root)` → Save.
3. En 1 o 2 minutos la página queda en `https://<usuario>.github.io/Puerta/`.

**Opción B: Netlify Drop**: entra a app.netlify.com/drop y arrastra la carpeta del proyecto.

### 4. Imprimir los QR
Abre `https://<tu-página>/imprimir.html`, confirma la dirección, elige el tamaño e imprime
(3 hojas: el QR grande y 4 esferas por hoja).
- **Opcional — siluetas "¿Quién es ese Pokémon?"**: marca la casilla y sale una hoja más con la
  silueta negra de cada Pokémon. Péguenlas junto a su esfera: los jueces ven la silueta en la
  puerta y la Poké-Cámara la revela a color.
- **QR grande**: en un lugar visible, a la altura de los ojos. Ahí también aparece el legendario.
- **Esferas**: recórtenlas por el borde y cuélguenlas en la puerta. Cada una trae su Pokémon
  (el nombre en gris de abajo es solo para ustedes).

### 5. Probar antes del concurso
Prueben con **varios celulares** (Android y iPhone), en la puerta y con la luz del pasillo.
Suban el volumen: los sonidos y la voz de la Pokédex son parte del show.

> Si cambian la dirección de la página (por ejemplo a Netlify), actualicen también las líneas
> `og:url`, `og:image` y `twitter:image` de `index.html` para que la vista previa salga bien.

## Consejos para que los QR se lean bien
- No los forren con plástico brillante ni enmicados: el reflejo impide leerlos.
- Que queden **planos** (no en superficies curvas) y sin arrugas.
- Mantengan el borde blanco alrededor del QR y no lo tapen.
- Pueden decorar **alrededor** del QR (un marco de regalo, de esfera o de Pokébola).
- Tamaño recomendado: QR de 6 cm (esfera de 9 cm). Si los jueces van a estar lejos, usen 8 cm.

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
