# Respuesta: datos para probar ADN y Aprobación Funcional en cdev

Listo el 2026-12-14. Todo lo de abajo está medido contra cdev con la cuenta de QA
`9061001` (cdev-qa).

## 1. cdev ya sirve #417

cdev corre master `88e0aba5`, el mismo código que prod. `GET
/inscripciones/animales` trae `adn_af` en cada candidato. Los JWT de antes siguen
valiendo.

## 2. Evento de 2027

**`9270001` · QA ADN 2027 APP (datos de prueba)**, fecha 2027-03-15, inscripción
abierta hasta 2099. Es una copia de 9061001: tiene las mismas 18 pruebas
funcionales y las categorías de morfología.

También hay un evento **`9270002`** de 2027, ya cerrado. Solo existe para que
dos animales tengan una inscripción funcional previa en 2027: no hace falta
usarlo.

## 3. Los casos, con `GET /inscripciones/animales?evento=9270001`

Todos son animales propios de la cuenta `9061001`, salvo el ajeno.

| animal | caso | `adn_af` medido |
|---|---|---|
| `exis:9061001` QA CDEV Yegua Uno | 1.ª del año, con aviso | `inscribible_funcional: true`, `errores: []`, `aviso: AdnAfProximaInscripcion` |
| `exis:9061001`, después de su alta funcional en 9270001 | 2.ª del año, bloqueada | `false` con `AdnFaltante` + `FuncionalNoAprobado` |
| `exis:9061002` QA CDEV Yegua Dos | `AdnNoAdmitido` (ADN 13) | `false` con `AdnNoAdmitido` («…(13 - PADRE Y MADRE NO ANALIZADOS/NO INFORMADOS) no es admitido…») + `FuncionalNoAprobado` |
| `pdre:9061001` QA CDEV Padrillo | inscribible (ADN 10 + AF aprobada) | `true`, sin errores, `aviso: null` |
| `exis:9061101` QA CDEV Yegua Tres | excepción de la administración | `true`, sin errores ni aviso. Sin la excepción estaría bloqueada (ya tiene una previa en 2027) |
| `extr:9061101` QA CDEV Extranjero | extranjero | `true`, sin errores ni aviso |
| `exis:9061003` | ajeno | `propio: false`, `adn_af: null` |

**El extranjero es `extr:9061101`, de la misma cuenta 9061001.** La cuenta
`9061201` y `extr:9061221` no existen en cdev.

Para la Yegua Uno el orden importa: primero se ve el aviso, después se hace el
alta funcional en 9270001 y recién ahí queda bloqueada.

## 4. El `422`

Ya lo probamos: un `POST /inscripciones` de `exis:9061002` con una prueba
funcional en 9270001 devuelve `422 inscripcion_invalida` con:

- `AdnNoAdmitido` y su `mensaje`;
- `FuncionalNoAprobado` y su `mensaje`;
- un código viejo del mismo payload (`JineteFaltante`), **sin** `mensaje`.

No se inscribió nada.

## Limpieza

Los datos quedan cargados hasta que nos pidan sacarlos. La limpieza borra solo
lo que cargamos, y **no borra inscripciones de la app** en 9270001: si hay
alguna, frena y la lista. Si quieren volver la Yegua Uno a «1.ª del año», den de
baja su inscripción en 9270001 o avísennos.
