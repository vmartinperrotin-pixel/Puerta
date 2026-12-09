# 🎁 Intercambio de Navidad (amigo secreto con duelos)

Una página para organizar el intercambio a distancia. Cada persona entra desde su celular, sin crear cuentas:

1. **Se inscribe** con su nombre desde el enlace que compartes en el grupo.
2. **Escribe lo que le gusta**: aficiones e ideas, tallas y lo que prefiere no recibir.
3. Tú, como organizador, **ves quién se ha unido** con tu contraseña de administrador y **haces el sorteo**.
4. Cada uno **abre su regalo** en pantalla y descubre a quién le regala y qué le gusta.
5. Si a alguien no le convence quién le tocó, presiona **«Duelo»**. Se empareja con otra persona que también quiera cambiar y juegan al mejor de 3 a **carbón, papel de regalo o tijeras**:
   - Carbón aplasta tijeras.
   - Papel de regalo envuelve carbón.
   - Tijeras cortan papel de regalo.

### Reglas del duelo (se cambian en el panel)

- **Quien gana decide** (opción predeterminada): el ganador ve a quién le regala el otro y elige si se intercambian.
- **Siempre se cambian**: al terminar se intercambian siempre; el duelo es por diversión.
- **Cambios máximos por persona** (1 de forma predeterminada).
- Nadie ve lo que eligió el otro hasta que los dos jugaron.
- Si el rival deja de responder 40 segundos, puedes reclamar la victoria.
- Nunca te empareja con la persona a la que le regalas ni con quien te regala a ti.

---

## Dónde está

- **Página del intercambio:** https://vmartinperrotin-pixel.github.io/Puerta/
- **Panel del organizador:** https://vmartinperrotin-pixel.github.io/Puerta/#admin

GitHub Pages ya está activado y publica la rama `ccr-f8f2577c-bt3gmp`: no hace falta tocar nada en **Settings → Pages**. Cada vez que se guardan cambios en esa rama, la página se actualiza sola en uno o dos minutos.

> Antes, en esta dirección estaba la Poké-Cámara Navideña. Sigue guardada en el historial de la rama (versión `88b2d83`) por si alguna vez la quieres recuperar.

---

## Cómo ponerlo en marcha (unos 15 minutos, gratis)

Los datos (nombres, gustos, sorteo y duelos) se guardan en **Firebase**, el servicio gratuito de Google. El plan gratuito alcanza de sobra para 18 personas.

### Paso 1. Crear el proyecto de Firebase

1. Entra en <https://console.firebase.google.com> con tu cuenta de Google.
2. Presiona **Crear un proyecto** y ponle un nombre, por ejemplo `intercambio-navidad`.
3. Google Analytics no hace falta: puedes desactivarlo.

### Paso 2. Activar el acceso anónimo

1. En el menú de la izquierda: **Compilación → Authentication → Comenzar**.
2. Pestaña **Método de acceso**, elige **Anónimo**, actívalo y presiona **Guardar**.
3. Pestaña **Configuración → Dominios autorizados**, presiona **Agregar dominio** y escribe `vmartinperrotin-pixel.github.io`.

### Paso 3. Conectar la página con tu proyecto

1. Presiona el engranaje ⚙️ → **Configuración del proyecto**.
2. Abajo, en **Tus apps**, presiona el ícono web **`</>`**, ponle un nombre (por ejemplo `intercambio`) y presiona **Registrar app**. No hace falta Firebase Hosting.
3. Verás un bloque `const firebaseConfig = { apiKey: "...", ... }`. Copia esos valores en [`js/config.js`](js/config.js). En GitHub: cambia a la rama `ccr-f8f2577c-bt3gmp` (la que se publica), abre el archivo, presiona el lápiz ✏️, cambia los valores y presiona **Commit changes**.

> Estos datos no son secretos: es normal que se vean en la página. Lo que protege la información son las reglas del paso 4. Si lo prefieres, pásaselos a Claude para que los ponga.

### Paso 4. Crear la base de datos y sus reglas de seguridad

1. Menú de la izquierda: **Compilación → Firestore Database → Crear base de datos**.
2. Elige una ubicación cercana (por ejemplo `nam5 (us-central)`) y **modo de producción**.
3. Ve a la pestaña **Reglas**, borra todo lo que hay, pega el contenido de [`firestore.rules`](firestore.rules) y presiona **Publicar**.

### Paso 5. Prepararlo e invitar a todos

1. Abre **https://vmartinperrotin-pixel.github.io/Puerta/#admin** (o presiona «Soy el organizador» al pie de la página).
2. Revisa el nombre del intercambio, el día de la entrega (viene puesto el 18 de diciembre), el presupuesto (viene puesto $300) y cuántas personas son (18). Después **crea tu contraseña de administrador**.
   Hazlo en cuanto esté publicada: la primera persona que entre en `#admin` es quien elige la contraseña.
3. Copia el **enlace para invitar** y compártelo en su grupo (hay un botón para WhatsApp).
4. Cuando estén todos, presiona **Hacer el sorteo**.

---

## Preguntas frecuentes

**Alguien cambió de celular o borró el navegador y ya no puede entrar.**
Al inscribirse, cada persona recibe su **enlace personal** (en su página, con un botón para mandárselo por WhatsApp). Si lo pierde, en tu panel de organizador abre su nombre y presiona **Copiar su enlace personal** para mandárselo.

**¿Puedo ver quién le regala a quién?**
Sí, en el panel hay un botón **Ver quién regala a quién**. Si tú también participas, verás tu propia sorpresa.

**Alguien se inscribió dos veces o por error.**
Antes del sorteo puedes quitarlo desde tu panel (**Quitar de la lista**). Después del sorteo, presiona **Deshacer el sorteo**, quítalo y vuelve a sortear.

**¿Quién puede ver los gustos de cada persona?**
Solo quien le regala y el organizador. Las reglas de la base de datos lo impiden para todos los demás, aunque sepan programar.

**Quiero entrar como organizador desde otro celular.**
Abre `#admin` en ese celular y escribe la contraseña. Al terminar puedes presionar **Salir del modo organizador**.

---

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página. |
| `css/estilos.css` | El diseño navideño. |
| `js/app.js` | Todas las pantallas: inscribirse, gustos, regalo, duelo y panel del organizador. |
| `js/logica.js` | El sorteo y las reglas de carbón, papel o tijeras. |
| `js/config.js` | **La configuración de tu proyecto de Firebase (paso 3).** |
| `js/firebase.js` | La librería oficial de Firebase (versión 13.4.0) empaquetada. No hace falta tocarla. |
| `firestore.rules` | Las reglas de seguridad que pegas en Firebase (paso 4). |

### Para desarrolladores: probar en local

Con los emuladores de Firebase (`firebase emulators:start --only auth,firestore`, con `firestore.rules` como reglas) y un servidor estático en `127.0.0.1`, abre la página agregando `?emu` a la dirección: se conecta a los emuladores en lugar del proyecto real.
