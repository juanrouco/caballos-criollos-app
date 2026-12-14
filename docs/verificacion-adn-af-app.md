# Verificación de ADN / Aprobación Funcional en la app

Corrida del **2026-12-14**, después de que cargaran los datos
(`docs/respuesta-datos-adn-af-cdev.md`). La app en el simulador (iPhone 17 Pro,
Expo Go, SDK 54) contra cdev, con la cuenta `cdev-qa` (9061001). Primera vez que
vemos la regla funcionando: hasta hoy sólo estaba cubierta por tests.

## Resultado en una línea

**Los siete casos dan lo que dice la respuesta**, y los dos que se ven en
pantalla se ven bien. El único que **no se puede ver en la app** es el de la
2.ª del año, y no por la regla: lo tapa el control de duplicados, que es
anterior.

## Lo medido en `GET /inscripciones/animales?evento=9270001`

| animal | esperado | medido |
| ------ | -------- | ------ |
| `pdre:9061001` Padrillo | inscribible | `true`, sin errores, sin aviso ✓ |
| `exis:9061001` Yegua Uno | aviso de 1.ª del año | `true` + `AdnAfProximaInscripcion` ✓ |
| `exis:9061002` Yegua Dos | `AdnNoAdmitido` (13) | `false` + `AdnNoAdmitido` y `FuncionalNoAprobado`, con sus textos ✓ |
| `exis:9061101` Yegua Tres | excepción | `true`, sin errores ni aviso ✓ |
| `extr:9061101` Extranjero | extranjero | `true`, sin errores ni aviso ✓ |
| `exis:9061003` | ajeno | `propio: false`, `adn_af: null` ✓ |
| cualquiera, evento 2026 | `rige: false` | `rige: false`, inscribible, sin textos ✓ |
| sin `evento` | sin dato | `adn_af: null` ✓ |

La respuesta sale con `Cache-Control: private, no-store`, como dice el contrato.

Un animal más que no figura en la lista de ustedes: **`pdre:9061101` «QA CDEV
Castrado»** también trae el aviso de 1.ª del año. No molesta; lo anotamos para
que no sorprenda.

## Lo que se ve en pantalla

**Bloqueado** (Yegua Dos, paso «Participación»): el bloque **Pruebas** queda sin
una sola prueba y en su lugar salen los dos mensajes del servidor, en rojo y
tal cual vienen. **Morfología** y **Tipo y Aptitud** se siguen ofreciendo, y
elegir morfología habilita el alta: el socio no queda encerrado, sólo sin
funcionales.

**Aviso** (Yegua Uno): el mismo lugar, en gris, y abajo las 18 pruebas
funcionales con sus categorías. El alta sigue de largo. La diferencia entre los
dos textos —uno explica una ausencia, el otro avisa de algo que todavía no
pasa— se lee sin tener que explicarla.

## Lo que no pudimos ver, y qué haría falta

El caso **`AdnFaltante`** (2.ª funcional del año). Hicimos el alta de la Yegua
Uno en 9270001 como ustedes sugirieron, y la API pasó a devolver lo esperado:

```
adn_af.inscribible_funcional = false
errores = [AdnFaltante, FuncionalNoAprobado]
```

Pero en la app ese animal ya no se puede elegir **en ese evento**: aparece
desactivado con «Ya está inscripto en este evento». Es el control de duplicados
de siempre, que corre antes que esto. O sea que la 2.ª inscripción del año, para
la app, es necesariamente **en otro evento de 2027**, y hoy hay uno solo abierto.

**Lo que pedimos, si es barato:** abrir `9270002` (el de 2027 que ya existe
cerrado), o sembrar un tercero abierto. Con eso la Yegua Uno queda lista para
mostrar el bloqueo en pantalla, sin tocar ningún otro dato.

## Lo que dejamos en cdev

La inscripción **9417545** (Yegua Uno, F.Z.B. · A, jinete «QA CDEV Vigente») en
9270001, hecha desde la app. **No la borramos a propósito**: es justo el estado
que hace falta para el caso de arriba, y el borrado avisa que para volver a
inscribir al animal hace falta que la Asociación lo habilite — no queríamos
dejarles ese trabajo.

Como ahora la Yegua Uno está bloqueada, el **aviso** se sigue pudiendo mostrar
con `pdre:9061101` («QA CDEV Castrado»), que está en la misma situación que
estaba ella.

Si prefieren el estado original, dennos de baja esa inscripción y la Yegua Uno
vuelve a ser «1.ª del año».
