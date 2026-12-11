# 🎄 Ruleta Regalona · Bitsis

Juego de regalos para la convivencia navideña. HTML + CSS + JavaScript puro: sin build, sin dependencias, sin servidor.
Toda la base de datos (premios, jugadores, fotos, fichas e historial) vive en el `localStorage` del navegador.

## Cómo se usa

1. Abrí `index.html` en Chrome, Edge o Firefox (doble clic alcanza).
   Si querés que el guardado sea más confiable, servílo desde una terminal en la carpeta del juego:
   `python -m http.server 8000` y entrá a `http://localhost:8000`.
2. **Premios** → subí un CSV con las columnas `codigo, nombre, imagen, categoria`.
   Tenés `premios-ejemplo.csv` como punto de partida y el botón *Descargar plantilla*.
3. **Participantes** → agregá nombre, foto y fichas iniciales de cada jugador (CRUD completo).
4. **Juego** → seguí los 4 pasos de la ronda.
5. **Historial** → premios entregados, *Exportar CSV*, *Descargar respaldo* (JSON) y *Reiniciar partida*.

## Reglas implementadas

- Cada premio: nombre, imagen, código numérico y categoría (`Galleta`, `Chocolate`, `Vale`, `Bebida Alcohólica`, `Tecnología`).
- **Premio Sorpresa** es un comodín de la primera ruleta: no tiene premios propios y, si sale, la última ruleta
  sortea **cualquier premio disponible** del pool (cada casilla va pintada con el color de su categoría real).
  En el historial queda marcado con 🎁 y con la categoría real del premio entregado.
- Cada jugador arranca con fichas de $1. Se pueden dar fichas en cualquier momento, incluso a media partida
  (botón **＋ Dar fichas a media partida** o los `+1`/`+5` de cada jugador).
- Ronda: **1)** ruleta de categorías con premios disponibles (+ comodín Premio Sorpresa) → **2)** apuestas de 1 a 3 fichas
  por jugador → **3)** ruleta de participantes (más fichas = más casillas, más chance) → **4)** ruleta del premio.
- Al cerrar el turno, **todos los que apostaron pierden sus fichas** y el premio sale del pool.
- La partida termina cuando se entregaron todos los premios o cuando nadie tiene fichas.
- Un mismo jugador puede ganar más de una vez.

## CSV de premios

```csv
codigo,nombre,imagen,categoria
1001,Galleta de jengibre artesanal,🍪,Galleta
3001,Vale de $20.000 en restaurantes,🎟️,Vale
5001,Auriculares inalámbricos,🎧,Tecnología
```

- `codigo`: obligatorio y numérico, sin repetir.
- `imagen`: URL, ruta relativa o emoji. Si está vacía se usa el emoji de la categoría.
- `categoria`: acepta las 5 categorías; también tolera alias y tildes (`bebida alcoholica`, `tecnologia`, `vales`, …).
  `Premio Sorpresa` **no** se carga en el CSV: es el comodín de la primera ruleta. Si aparece en una fila,
  el importador la rechaza con un mensaje explicando que no lleva premios asociados.
- Separador `,`, `;`, tab o `|` detectado automáticamente, y soporta campos entre comillas.

## Persistencia

Todo se guarda bajo la clave `ruleta-regalona.v1`. Las fotos se recomprimen a 320×320 JPEG al subirlas,
para que entren decenas de jugadores sin llenar el almacenamiento. Ojo: `localStorage` es **por navegador y por origen**;
si abrís el archivo desde otra máquina u otro navegador, no vas a ver los datos.

Antes de la fiesta, usá **Historial → Descargar respaldo** para tener un JSON con premios, jugadores, fotos y fichas.
Si algo se rompe, **Restaurar respaldo** lo devuelve tal cual estaba.

## Estructura

```
index.html            interfaz (4 pestañas)
styles.css            tema navideño
app.js                estado, ruletas en canvas, CSV, CRUD de jugadores
premios-ejemplo.csv   datos de prueba
```
