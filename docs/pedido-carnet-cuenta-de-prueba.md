# Pedido: que «Mi carnet» muestre algo

La sección **Mi carnet** está terminada en la app (#63) y no la pudimos ver
funcionando nunca. En cdev muestra siempre lo mismo:

> No se encuentra registrado como socio.

No es un bug: es la respuesta correcta a lo que devuelve la API para la cuenta
que usamos. Lo que falta son **datos**, no código.

## Lo que pasa hoy, con la cuenta de QA de cdev

```
GET  /perfil          → 200 { "perfil": { "id": 9061001, "nombre": "QA",
                                          "apellido": "CDEV", "socio": null } }
POST /perfil/carnet   → 404 { "code": "sin_carnet",
                              "message": "La cuenta no tiene carnet de socio" }
```

La pantalla pide las dos cosas al abrirse; con ese 404 no hay QR que dibujar,
así que muestra el cartel y se termina ahí. Tampoco hay botón de reintentar, a
propósito: insistir daría lo mismo y haría creer que falló algo.

Lo volvimos a comprobar el 17/12/2026, y no es sólo cdev: entrando en
**producción** con la cuenta institucional (`gerencia@caballoscriollos.com`) la
pantalla dice lo mismo, porque esa cuenta tampoco tiene `NroSocio`. Así que hoy
no tenemos, en ningún lado, una cuenta con la que ver el carnet.

## Lo que pedimos

**Una cuenta en cdev que califique para carnet.** Puede ser la misma de QA
(`IdUsuario 9061001`, `cdev-qa@example.invalid`) o una nueva, como les quede
más cómodo.

La regla la fija `Socio::califica` y son tres condiciones sobre `tblUsuarios`:

| Columna      | Hoy en la cuenta de QA | Lo que hace falta |
| ------------ | ---------------------- | ----------------- |
| `Estado`     | 1                      | 1                 |
| `Habilitado` | 1                      | 1                 |
| `NroSocio`   | vacío                  | un número         |

O sea: **alcanza con cargarle un `NroSocio`**. No hace falta `Empadronado = 2`
ni que esté vinculada al padrón — eso ya está decidido así (D-63-3).

Dos preferencias, ninguna bloqueante:

- **Que el número exista en el padrón de cdev.** La *categoría* que la tarjeta
  muestra al lado del número sale del padrón
  (`ReglasInscripcion::TipoSocioDe`), no de la cuenta. Con un número inventado
  el carnet funciona igual, pero sale sin categoría y no podemos verificar esa
  parte.
- **Si pueden, una segunda cuenta con `NroSocio` y sin fila de padrón.** Es el
  caso «socio sin categoría», que la app contempla y nunca vimos. Si es
  trabajo, lo dejamos para después.

Como cdev es copia del backup de producción, pedimos que el número **no sea el
de un socio real** si eso puede confundirse con un dato vivo; cualquier número
de la serie de prueba nos sirve.

## Qué aparece cuando esté

La pantalla se arma sola, no hay nada que programar de nuestro lado:

- el **QR** dibujado en la app (no una imagen bajada: el socio lo saca en la
  tranquera y esperar una descarga ahí no sirve);
- el **nombre** de la cuenta y la línea `Socio N° 1234 · Activo`;
- la leyenda «Datos declarados en la cuenta del socio. No informa estado de
  cuota.», la misma que imprime el PDF;
- el botón **Bajar en PDF** (`GET /perfil/carnet.pdf`);
- **Renovar el código**, con su confirmación.

Con eso podemos probar de punta a punta lo que hoy está sin estrenar: la
emisión, que es idempotente y se vuelve a pedir en cada apertura; la rotación,
y que el QR viejo deje de validar; y el PDF.

**Un detalle del QR en cdev:** la URL que codifica es el origen de la propia
API más `/v/{token}`, así que en cdev va a decir `http://127.0.0.1:8191/v/…`.
Desde el Mac abre bien; escaneado con la cámara de un teléfono, no. Para una
demo con el QR escaneado de verdad hace falta que cdev se sirva en una
dirección que el teléfono alcance — si eso es fácil, bienvenido; si no, con
abrirlo desde el navegador del Mac nos alcanza para verificar.

## Aparte, una decisión que es de ustedes

Lo de arriba resuelve que **nosotros** veamos el carnet. Pero el cartel «No se
encuentra registrado como socio.» lo va a seguir viendo, en producción,
cualquiera que entre a la app sin ser socio: hoy esa sección es, para esa
persona, una pantalla que no hace nada.

No estamos pidiendo cambiarlo — sólo lo dejamos anotado, porque la decisión es
de producto y no nuestra. Las salidas que se nos ocurren, por si sirven:

1. **Dejarlo como está.** Es honesto y es una línea de texto.
2. **Esconder la sección del menú** cuando la cuenta no es socia. Nos obliga a
   saber antes de abrirla si califica; `GET /perfil` ya lo dice (`socio`), así
   que es barato.
3. **Decir cómo asociarse** debajo del cartel: un texto y, si existe, un link.
   Convierte un callejón sin salida en algo útil.

Si eligen la 2 o la 3, díganlo y lo hacemos; no es trabajo grande en ninguno de
los dos casos.
