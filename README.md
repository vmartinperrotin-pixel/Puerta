# 🎁 Intercambio de Navidad (amigo invisible con duelos)

Una web para organizar el amigo invisible a distancia. Cada persona entra desde su móvil, sin crear cuentas:

1. **Se apunta** con su nombre desde el enlace que compartes en el grupo.
2. **Escribe lo que le gusta**: aficiones e ideas, tallas y lo que prefiere no recibir.
3. Tú, como organizador, **ves quién se ha unido** con tu contraseña de administrador y **haces el sorteo**.
4. Cada uno **abre su regalo** en pantalla y descubre a quién le regala y sus gustos.
5. Si a alguien no le convence quién le ha tocado, pulsa **«Duelo»**. Se empareja con otra persona que también quiera cambiar y juegan al mejor de 3 a **carbón, papel de regalo o tijeras**:
   - Carbón aplasta tijeras.
   - Papel de regalo envuelve carbón.
   - Tijeras cortan papel de regalo.

### Reglas del duelo (las cambias en el panel)

- **Quien gana decide** (por defecto): el ganador ve a quién le regala el otro y elige si se intercambian.
- **Siempre se cambian**: al acabar se intercambian siempre; el duelo es por diversión.
- **Cambios máximos por persona** (por defecto 1).
- Nadie ve lo que elige el otro hasta que los dos han jugado.
- Si el rival deja de responder 40 segundos, puedes reclamar la victoria.
- Nunca te emparejará con la persona a la que regalas ni con quien te regala a ti.

---

## Cómo ponerla en marcha (unos 15 minutos, gratis)

La web se publica gratis con **GitHub Pages**, y los datos (nombres, gustos, sorteo y duelos) se guardan en **Firebase**, el servicio gratuito de Google. El plan gratuito sobra para 18 personas.

### Paso 1. Crear el proyecto de Firebase

1. Entra en <https://console.firebase.google.com> con tu cuenta de Google.
2. Pulsa **Crear un proyecto** y ponle un nombre, por ejemplo `intercambio-navidad`.
3. Google Analytics no hace falta: puedes desactivarlo.

### Paso 2. Activar el acceso anónimo

1. En el menú de la izquierda: **Compilación → Authentication → Comenzar**.
2. Pestaña **Método de acceso**, elige **Anónimo**, actívalo y pulsa **Guardar**.
3. Pestaña **Configuración → Dominios autorizados**, pulsa **Agregar dominio** y escribe `vmartinperrotin-pixel.github.io`.

### Paso 3. Conectar la web con tu proyecto

1. Pulsa el engranaje ⚙️ → **Configuración del proyecto**.
2. Abajo, en **Tus apps**, pulsa el icono de web **`</>`**, ponle un nombre (por ejemplo `intercambio`) y pulsa **Registrar app**. No hace falta Firebase Hosting.
3. Verás un bloque `const firebaseConfig = { apiKey: "...", ... }`. Copia esos valores en el archivo [`js/config.js`](js/config.js) de este repositorio. En GitHub: abre el archivo, pulsa el lápiz ✏️, sustituye los valores y pulsa **Commit changes**.

> Estos datos no son secretos: es normal que se vean en la web. Lo que protege la información son las reglas del paso 4. Si lo prefieres, pásaselos a Claude para que los ponga.

### Paso 4. Crear la base de datos y sus reglas de seguridad

1. Menú de la izquierda: **Compilación → Firestore Database → Crear base de datos**.
2. Elige una ubicación cercana (por ejemplo `eur3 (europe-west)`) y **modo de producción**.
3. Ve a la pestaña **Reglas**, borra todo lo que hay, pega el contenido de [`firestore.rules`](firestore.rules) y pulsa **Publicar**.

### Paso 5. Publicar la web

1. En GitHub, en este repositorio: **Settings → Pages**.
2. En **Build and deployment**, elige **Deploy from a branch**, rama **main** y carpeta **/(root)**. Pulsa **Save**.
3. En un par de minutos estará en: **https://vmartinperrotin-pixel.github.io/Puerta/**

### Paso 6. Prepararlo e invitar a todos

1. Abre **https://vmartinperrotin-pixel.github.io/Puerta/#admin** (o pulsa «Soy el organizador» al pie de la página).
2. Pon el nombre del intercambio, el día de la entrega, el presupuesto, cuántas personas sois (18) y **crea tu contraseña de administrador**.
   Hazlo nada más publicar: la primera persona que entre en `#admin` es quien elige la contraseña.
3. Copia el **enlace para invitar** y compártelo en vuestro grupo (hay un botón para WhatsApp).
4. Cuando estén todos, pulsa **Hacer el sorteo**.

---

## Preguntas frecuentes

**Alguien ha cambiado de móvil o ha borrado el navegador y ya no entra.**
Al unirse, cada persona recibe su **enlace personal** (en su página, con un botón para enviárselo por WhatsApp). Si lo pierde, en tu panel de organizador abre su nombre y pulsa **Copiar su enlace personal** para mandárselo.

**¿Puedo ver quién regala a quién?**
Sí, en el panel hay un botón **Ver quién regala a quién**. Si tú también participas, verás tu propia sorpresa.

**Alguien se ha apuntado dos veces o por error.**
Antes del sorteo puedes quitarlo desde tu panel (**Quitar de la lista**). Después del sorteo, pulsa **Deshacer el sorteo**, quítalo y vuelve a sortear.

**¿Quién puede ver los gustos de cada persona?**
Solo quien le regala y el organizador. Las reglas de la base de datos lo impiden para todos los demás, aunque sepan programar.

**Quiero entrar como organizador desde otro móvil.**
Abre `#admin` en ese móvil y escribe la contraseña. Al terminar puedes pulsar **Salir del modo organizador**.

---

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página. |
| `css/estilos.css` | El diseño navideño. |
| `js/app.js` | Todas las pantallas: unirse, gustos, regalo, duelo y panel del organizador. |
| `js/logica.js` | El sorteo y las reglas de carbón, papel o tijeras. |
| `js/config.js` | **La configuración de tu proyecto de Firebase (paso 3).** |
| `js/firebase.js` | La librería oficial de Firebase (versión 13.4.0) empaquetada. No hace falta tocarla. |
| `firestore.rules` | Las reglas de seguridad que pegas en Firebase (paso 4). |

### Para desarrolladores: probar en local

Con los emuladores de Firebase (`firebase emulators:start --only auth,firestore`, con `firestore.rules` como reglas) y un servidor estático en `127.0.0.1`, abre la página añadiendo `?emu` a la dirección: se conecta a los emuladores en lugar de al proyecto real.
