/* =========================================================
   ✏️  CONFIGURACIÓN — ¡Edita solo este archivo!
   Aquí cambias el nombre del salón, los Pokémon, los textos
   y las pistas. No necesitas tocar el resto del código.
   ========================================================= */

window.CONFIG = {
  // Nombre del grupo o salón (aparece en la portada y en la medalla)
  salon: "Nuestro salón",

  // Título de la página
  titulo: "Poké-Cámara Navideña",

  // Dirección donde va a estar publicada la página (la de GitHub Pages, por ejemplo).
  // Si la dejas vacía "", se usa automáticamente la dirección actual.
  // Se usa para generar los códigos QR en imprimir.html.
  urlSitio: "",

  // La historia que aparece en la portada
  historia:
    "¡Alerta navideña! Los Pokémon de la Navidad se escondieron en nuestra puerta y, " +
    "sin ellos, Delibird no puede repartir los regalos. Activa la Poké-Cámara, " +
    "encuéntralos a todos… y descubre al legendario. ⭐",

  // Mensaje que aparece al completar la Pokédex
  mensajeFinal:
    "La Navidad, como un buen equipo Pokémon, es mejor cuando estamos juntos. " +
    "¡Gracias por visitar nuestra puerta y feliz Navidad! 🎄",

  // Los Pokémon escondidos en la puerta.
  //  - id: palabra corta, sin espacios ni acentos (va dentro del código QR)
  //  - imagen: pon aquí su dibujo, por ejemplo "img/pikachu.png".
  //            Si está vacía "", se usa el emoji.
  //  - pista: aparece en la Pokédex mientras todavía no lo encuentran
  pokemon: [
    {
      id: "pikachu",
      nombre: "Pikachu Santa",
      emoji: "⚡",
      imagen: "img/pikachu.webp",
      color: "#F7D02C",
      tipo: "Eléctrico · Navideño",
      descripcion:
        "Se puso el gorro de Santa para encender las luces del árbol. " +
        "¡Con un solo Impactrueno ilumina toda la escuela!",
      pista: "Busca donde brillan las luces ✨",
    },
    {
      id: "delibird",
      nombre: "Delibird",
      emoji: "🎁",
      imagen: "img/delibird.webp",
      color: "#E3350D",
      tipo: "Hielo · Volador",
      descripcion:
        "Reparte regalos a todos los salones. Dicen que guarda el mejor " +
        "regalo para el grupo con la puerta más bonita… 😉",
      pista: "Revisa los regalos 🎁",
    },
    {
      id: "stantler",
      nombre: "Stantler",
      emoji: "🦌",
      imagen: "img/stantler.webp",
      color: "#B5651D",
      tipo: "Normal",
      descripcion:
        "El reno favorito de Santa. Quien mira sus cuernos siente de " +
        "inmediato el espíritu navideño.",
      pista: "Los renos siempre van adelante del trineo 🛷",
    },
    {
      id: "snover",
      nombre: "Snover",
      emoji: "🎄",
      imagen: "img/snover.webp",
      color: "#3FA34D",
      tipo: "Planta · Hielo",
      descripcion:
        "Parece un pequeño árbol de Navidad. En diciembre los alumnos lo " +
        "decoran con esferas y le cantan villancicos.",
      pista: "Busca algo verde y con esferas 🎄",
    },
    {
      id: "vulpix",
      nombre: "Vulpix de Alola",
      emoji: "❄️",
      imagen: "img/vulpix.webp",
      color: "#7CC8F2",
      tipo: "Hielo",
      descripcion:
        "Su aliento helado crea la nieve que cae sobre nuestra puerta. " +
        "Le encanta jugar en la nieve con sus amigos.",
      pista: "Donde cae la nieve ❄️",
    },
    {
      id: "snorlax",
      nombre: "Snorlax",
      emoji: "😴",
      imagen: "img/snorlax.webp",
      color: "#3B6E8F",
      tipo: "Normal",
      descripcion:
        "Comió tanto en la cena de Navidad que se quedó dormido junto a la " +
        "puerta. ¡Solo despierta con villancicos!",
      pista: "Alguien está durmiendo abajo… 💤",
    },
  ],

  // ⭐ El Pokémon LEGENDARIO: aparece al final, cuando ya atraparon a todos,
  // apuntando al QR GRANDE de la puerta (el de entrada). No necesita QR propio.
  // Si no lo quieren, pongan:  legendario: null,
  legendario: {
    id: "articuno",
    nombre: "Articuno",
    emoji: "🐦",
    imagen: "img/articuno.webp",
    color: "#5BC0EB",
    tipo: "Hielo · Volador · Legendario",
    descripcion:
      "El guardián legendario del invierno. Solo aparece cuando todos los Pokémon " +
      "navideños están juntos, y con sus alas trae la primera nevada de la Navidad.",
  },
};
