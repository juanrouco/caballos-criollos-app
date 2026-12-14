# Pedido: datos para probar ADN y Aprobación Funcional en cdev

La app ya implementa el contrato de #417 (el `adn_af` de `GET
/inscripciones/animales` y los tres códigos nuevos del `422`). Está cubierto con
tests, pero **no lo pudimos ver funcionando ni una vez**: en cdev, hoy, la regla
no se puede ejercitar. Lo que falta son **datos y un deploy**, no código nuestro.

Medido en cdev el **2026-12-14**, con la cuenta de QA `9061001`.

## Lo que falta en cdev, por orden de importancia

### 1. cdev todavía no sirve #417

El campo no viene en absoluto, ni siquiera en `null`:

```
GET /inscripciones/animales?evento=9061001&sexo=2&sba=9061001
→ 200 { "data": [ { "id": "exis:9061001", …,
                    "castrado": false, "ya_inscripto": false } ] }
```

Las claves que devuelve son exactamente `castrado`, `fecha_nacimiento`, `id`,
`nombre`, `pelo`, `propio`, `rp`, `sba`, `sexo`, `ya_inscripto`. No hay
`adn_af`. O sea que cdev corre un árbol anterior al deploy del 14/12.

Esto no rompe la app —el campo ausente lo tomamos como *sin dato*, igual que
`adn_af: null`, y el alta sigue como siempre— pero quiere decir que **mientras
cdev no se actualice no hay nada que probar**, ni siquiera el caso 1.

### 2. No hay ningún evento de 2027

Y la regla rige **desde 2027**. Los eventos que hoy ofrece
`GET /inscripciones/eventos` a esa cuenta:

| evento | fecha |
| ------ | ----- |
| 2130 · EXPO FICCC 2023 | 2023-03-28 |
| 9061001 · QA CDEV (copia del 3123) | 2026-11-10 |
| 9061102 · QA CDEV pide Renspa | 2026-11-10 |
| 9061103 · QA CDEV con alertas | 2026-11-10 |
| 9110001 · QA COTIZACION APP | 2026-12-16 |

Con cualquiera de esos, `rige` sale `false` y todo queda como hoy. **Hace falta
un evento sembrado con fecha en 2027** y con pruebas funcionales en sus
opciones; si es una copia de 9061001 con la fecha corrida, mejor, porque esa
ventana de inscripción ya está abierta (`inscripcion_hasta: 2099-12-31`) y
podemos hacer altas de verdad.

### 3. Las tablas de ADN están vacías

Es lo que ya nos habían dicho, y es lo que falta para los casos bloqueados.

## Lo que pedimos, caso por caso

Los animales **propios** de la cuenta `9061001` son tres, y los tres nacieron en
2015 (lo cual viene bien: el resultado 11 no se les admite):

| animal | nombre | nacimiento |
| ------ | ------ | ---------- |
| `pdre:9061001` | QA CDEV Padrillo | 2015-03-02 |
| `exis:9061001` | QA CDEV Yegua Uno | 2015-03-02 |
| `exis:9061002` | QA CDEV Yegua Dos | 2015-03-03 |

Con eso, el reparto que nos serviría:

| caso del contrato | qué hace falta | con qué animal |
| ----------------- | -------------- | -------------- |
| 2 · 1.ª del año, con `aviso` | que no tenga ADN ni AF, y que **no** tenga todavía una funcional en 2027 | `exis:9061001` |
| 3 · 2.ª del año, bloqueado | lo mismo, pero ya con una funcional de 2027 inscripta (la hacemos nosotros, es el paso anterior) | `exis:9061001` |
| `AdnNoAdmitido` | ADN finalizado con resultado **13**, o con **11** (nació en 2015, así que el 11 tampoco se admite) | `exis:9061002` |
| inscribible | ADN finalizado con resultado **10** y la AF **aprobada** | `pdre:9061001` |
| excepción | una excepción cargada para un animal en el evento de 2027 | el que les quede cómodo |

Dos cosas que **no** hace falta pedir: el caso 1 (`rige: false`) sale solo con
los eventos de 2026 que ya están, y el caso 4 (`adn_af: null`) también, porque
la cuenta ya tiene animales ajenos a mano (`exis:9061003`, `exis:9061004`,
`pdre:9061005`, todos con `propio: false`).

El animal **extranjero** sería el único que nos falta del lado de los datos: la
cuenta `9061201` tiene uno (`extr:9061221`), así que si prefieren montar todo
sobre esa cuenta en lugar de la `9061001`, para nosotros es igual — sólo
díganlo, porque las dos claves de QA las tenemos.

## Por qué no alcanza con probar contra producción

Prod ya tiene el deploy y tiene datos reales, así que **la parte de leer** (el
`adn_af` de A2, con sus textos) la podemos verificar ahí con puras consultas,
sobre eventos de 2027 que ya existan. Lo que no podemos hacer en prod es el
`POST`: el `422` con los tres códigos nuevos, que es justamente la parte que
protege contra la carrera entre la consulta y el alta, sólo se puede ejercitar
donde se pueda escribir. Eso es cdev o nada.

## Qué verificamos cuando esté

- Que con `inscribible_funcional: false` la lista de **Pruebas** quede vacía y
  en su lugar salgan los `mensaje` del servidor, tal cual vienen, y que
  **Morfología** y **Tipo y Aptitud** se sigan ofreciendo (el alta tiene que
  poder terminar igual).
- Que el `aviso` de la primera del año se vea y **deje seguir**.
- Que el `422` muestre el `mensaje` del código nuevo y siga traduciendo los
  viejos que vengan en la misma respuesta.
- Que un animal ajeno no muestre nada ni quede dado por inscribible.

Nada de eso necesita trabajo nuevo de nuestro lado: está implementado y lo que
falta es confirmarlo contra datos.
