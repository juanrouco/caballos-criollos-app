# Contrato de la API: ADN y Aprobación Funcional en la inscripción (#417)

Ya está en la API de prod (deploy del 14/12/2026). La app puede implementarlo
ahora; no hay que esperar nada del lado del servidor.

Fuente: `src/apiv2/README.md` del repo `caballos-criollos` (master), secciones
`POST /inscripciones` (el `422`) y `GET /inscripciones/animales` (A2).

## La regla (lo que decidió la ACCC)

- Rige para eventos **desde 2027**. El año es el de la fecha del evento.
- Solo cuentan las inscripciones a **pruebas funcionales**, rodeo incluido.
  Morfología y Tipo y Aptitud **nunca** se restringen por esto.
- La **1.ª** inscripción funcional del año del animal pasa siempre.
- Desde la **2.ª**, el animal necesita:
  - ADN finalizado con un resultado admitido: 10 siempre; 11 solo nacidos antes
    de 2014; 13 solo extranjeros; el 70 nunca;
  - la Aprobación Funcional aprobada.
- Los animales **extranjeros** se pueden inscribir siempre (la ACCC los revisa
  aparte).
- La administración puede cargar una **excepción** para un animal en un evento
  (cubre ADN, AF o las dos). La API ya la tiene en cuenta.

## 1. Al elegir el animal: `adn_af` en `GET /inscripciones/animales`

**La app tiene que mandar `evento`** en esta consulta. Sin `evento`, `adn_af` es
`null`.

Cada candidato trae un campo nuevo `adn_af`:

```json
{ "id": "exis:900001", "nombre": "…", "sba": "…", "rp": "…", "sexo": 2,
  "fecha_nacimiento": "2019-10-02", "pelo": "…",
  "propio": true, "ya_inscripto": false, "castrado": false,
  "adn_af": {
    "rige": true,
    "inscribible_funcional": false,
    "errores": [
      { "codigo": "AdnFaltante",         "mensaje": "El animal no tiene ADN finalizado. Desde la segunda inscripción a pruebas funcionales del año se exige ADN." },
      { "codigo": "FuncionalNoAprobado", "mensaje": "El animal no tiene la Aprobación Funcional. Desde la segunda inscripción a pruebas funcionales del año se exige." }
    ],
    "aviso": null
  } }
```

| campo | qué es |
|---|---|
| `adn_af` = `null` | **sin dato**, no «inscribible». Sale así sin `evento`, con un evento que no existe, o si el animal no es del usuario (de un animal ajeno no se revela nada). |
| `rige` | `false` para un evento anterior a 2027. Entonces `inscribible_funcional` es `true`, `errores` vacío y `aviso` `null`. |
| `inscribible_funcional` | si el animal se puede inscribir a **pruebas funcionales** (rodeo incluido) en ese evento. |
| `errores` | por qué no. Los mismos códigos y textos que daría el `POST`, en el mismo orden. Vacío si es inscribible. |
| `aviso` | `null`, o `{ "codigo": "AdnAfProximaInscripcion", "mensaje": "…" }` cuando es la 1.ª del año y al animal le falta algo que se le va a exigir desde la próxima. **No bloquea.** |

Lo que tiene que hacer la app:

1. Con `inscribible_funcional: false`: **no ofrecer ninguna prueba funcional**
   de `GET /inscripciones/eventos/{id}/opciones` (la lista `pruebas`, rodeo
   incluido) y mostrar los `mensaje` de `errores`. Morfología y Tipo y Aptitud
   se siguen ofreciendo.
2. Si viene `aviso`, mostrar su `mensaje` (informativo) y dejar seguir.
3. Es una **ayuda, no una garantía**: entre la consulta y el alta puede entrar
   otra inscripción, y el `POST` valida de nuevo (ver 2).

La respuesta de A2 sale con `Cache-Control: private, no-store`: no cachearla
entre usuarios.

## 2. Al inscribir: el `422` de `POST /inscripciones`

La forma del `422 inscripcion_invalida` no cambia. Hay **3 códigos nuevos**, que
son los únicos que traen un campo `mensaje`:

```json
{
  "codigo": "inscripcion_invalida",
  "errores": [
    { "codigo": "AdnFaltante", "campo": null, "prueba": null, "categoria": null,
      "mensaje": "El animal no tiene ADN finalizado. Desde la segunda inscripción a pruebas funcionales del año se exige ADN." },
    { "codigo": "JineteFaltante", "campo": "...", "prueba": 3, "categoria": 12 }
  ]
}
```

| código | cuándo |
|---|---|
| `AdnFaltante` | 2.ª funcional del año y el animal no tiene ADN finalizado |
| `AdnNoAdmitido` | tiene ADN, pero el resultado no es admitido (el `mensaje` trae el código y la descripción reales) |
| `FuncionalNoAprobado` | no tiene la Aprobación Funcional |

Los tres van con `prueba` y `categoria` en `null`: el error es de la
inscripción, no de una prueba.

**Regla:** si un error trae `mensaje`, se muestra tal cual. Si no, la app sigue
traduciendo el `codigo` como hoy. Una versión vieja de la app que ignora
`mensaje` ve códigos desconocidos y muestra su texto genérico: no se rompe nada,
y el alta igual queda bloqueada.

## Textos

Los textos vienen del servidor; la app no tiene que escribirlos. Son los mismos
que muestra la web. Para referencia:

- `AdnFaltante`: «El animal no tiene ADN finalizado. Desde la segunda inscripción
  a pruebas funcionales del año se exige ADN.»
- `AdnNoAdmitido`: «El resultado de ADN del animal (13 - PADRE Y MADRE NO
  ANALIZADOS/NO INFORMADOS) no es admitido. Desde la segunda inscripción a
  pruebas funcionales del año se exige un resultado admitido.» Para un 11 de un
  nacido desde 2014 agrega: «El resultado 11 sólo se admite para nacidos antes de
  2014.»
- `FuncionalNoAprobado`: «El animal no tiene la Aprobación Funcional. Desde la
  segunda inscripción a pruebas funcionales del año se exige.»
- `AdnAfProximaInscripcion` (el aviso), según lo que falte:
  - «Esta es la primera inscripción del animal a pruebas funcionales del año.
    Desde la próxima se le va a exigir ADN finalizado con un resultado admitido,
    que hoy no tiene.»
  - «… Desde la próxima se le va a exigir la Aprobación Funcional, que hoy no
    tiene.»
  - «… Desde la próxima se le van a exigir ADN finalizado con un resultado
    admitido y la Aprobación Funcional, que hoy no tiene.»

## Para probar

- **Prod**: los datos de ADN son reales (los trae el WS de SRA todas las
  semanas) y la regla rige para los eventos de 2027. Probar ahí es tocar animales
  y eventos reales: solo consultas de A2, sin `POST`.
- **cdev**: las tablas de ADN existen pero están vacías. Para probar los casos
  bloqueados (2.ª del año sin ADN, ADN no admitido, sin AF, con excepción,
  extranjero) hay que pedir que se carguen datos de prueba.

## Casos que conviene cubrir en la app

1. Evento 2026: `rige: false`, todo como hoy.
2. 1.ª del año sin ADN: se ofrecen las funcionales y aparece el `aviso`.
3. 2.ª del año sin ADN ni AF: sin funcionales y con los dos `errores`; morfología
   sigue disponible.
4. Animal ajeno o búsqueda sin `evento`: `adn_af: null`, la app no muestra nada
   ni lo da por inscribible.
5. Un `422` con un código nuevo y uno viejo juntos: el nuevo se muestra con su
   `mensaje` y el viejo se traduce como siempre.
