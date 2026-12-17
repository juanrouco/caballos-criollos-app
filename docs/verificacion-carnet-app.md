# Verificación: «Mi carnet» con los datos de cdev

Cargados los datos que pedimos en
[`pedido-carnet-cuenta-de-prueba.md`](pedido-carnet-cuenta-de-prueba.md), la
sección se vio funcionando por primera vez. Verificado el **17/12/2026** contra
cdev (`http://127.0.0.1:8191`) con la cuenta de QA (`IdUsuario 9061001`), en el
simulador de iPhone 17 Pro.

## Lo que cargaron

| Cuenta    | NroSocio | Padrón                              | Caso                   |
| --------- | -------- | ----------------------------------- | ---------------------- |
| 9061001   | 9110901  | «QA COTIZ SOCIO ACTIVO (prueba)»    | socio con categoría    |
| 9061101   | 9110999  | sin fila                            | socio sin categoría    |

Ninguno de los dos números es de un socio real.

## Lo que da la API

```
GET  /perfil        → socio: { numero: "9110901", categoria: "ACTIVO",
                               nombre_padron: "QA COTIZ SOCIO ACTIVO (prueba)" }
POST /perfil/carnet → 200 { carnet: { url: ".../v/{token}", emitido: "…" } }
GET  /perfil/carnet.pdf → 200, application/pdf (el cuerpo empieza con %PDF-1.3)
GET  /socios/verificacion/{token}  → 200 { valido: true, socio: {…} }
GET  /socios/verificacion/{basura} → 404
```

El 404 del token inválido es el que `verificarSocio()` convierte en
`{ valido: false }`: un veredicto, no una falla.

## Lo que se ve en la app

El QR dibujado en pantalla, «QA CDEV», la línea **Socio N° 9110901 · ACTIVO**,
la leyenda «Datos declarados en la cuenta del socio. No informa estado de
cuota.», el botón **Bajar en PDF** y **Renovar el código**. El encabezado del
menú lateral pasó a mostrar `SOCIO N° 9110901` debajo del nombre, que es el
caso que el cambio del menú (PR #5) no había podido mostrar nunca.

## La rotación, probada de punta a punta

Desde la app, **Renovar el código** → confirmación → Aceptar:

1. el QR de la pantalla cambia;
2. `POST /perfil/carnet` devuelve un token distinto;
3. el token viejo (`a29bbb7c…`) pasa a dar **404** en la verificación;
4. el nuevo (`a384d591…`) verifica bien, con nombre, número y categoría.

Es la primera vez que se ejercita la rotación: estaba escrita y sin estrenar.

## El caso «socio sin categoría», también visto

Con la cuenta `cdev-relleno` (`IdUsuario 9061101`, NroSocio 9110999, sin fila
de padrón), que en cdev entra con la misma clave que `cdev-qa`:

```
GET  /perfil        → socio: { numero: "9110999", categoria: null,
                               nombre_padron: null }
POST /perfil/carnet → 200
GET  /socios/verificacion/{token} → 200 { valido: true,
                                          socio: { categoria: null, … } }
```

En pantalla, el carnet se arma igual y la línea dice **Socio N° 9110999**, sin
el ` · ACTIVO` y sin separador colgando. El encabezado del menú también muestra
el número. O sea: la categoría ausente no rompe nada, que era lo que había que
comprobar.

**Ojo con la clave:** la de `cdev-relleno` es la misma que la de `cdev-qa` por
ahora. Si alguien regenera los escenarios de cdev, vuelve a ser una al azar y
hay que pedirla de nuevo.

## Aviso del equipo de la API, que conviene no perder

> Si borran los datos de prueba de cotización, el socio 9110901 desaparece del
> padrón y la cuenta 9061001 sigue teniendo carnet, pero sale sin categoría.

O sea que esa misma cuenta puede caer sola en el segundo caso. No es un
problema —la pantalla lo contempla—, pero explica por qué un día el carnet
puede aparecer sin la categoría sin que nadie haya tocado la app.
