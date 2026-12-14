import React from 'react';
import { View, Text } from 'react-native';
import { Card, Divider, F } from './components';
import { withAlpha } from './theme';
import { formatDate } from './format';
import HtmlSimple from './HtmlSimple';
import { formatPesos, nombreEstadoPago, tonoEstadoPago, hayQuePagar } from './pagoInscripcion';

// El bloque de pago de una inscripción: el importe, el estado y —cuando hay
// algo que abonar— el mensaje de la ACCC con los datos bancarios para la
// transferencia.
//
// Lo comparten las tres pantallas donde aparece, con los mismos textos: el
// final del alta, el detalle de la inscripción y, plegado, el listado. Los
// datos bancarios los decide el servidor: si `textos` no viene, no se pinta
// nada: es la ACCC la que dice cuándo corresponde pedirle plata al socio.
//
// `pago` en null significa que no hay nada que abonar a la ACCC por esta
// inscripción, y entonces el bloque entero no se pinta (no se muestra «$ 0»:
// un cero invita a buscar un pago que no existe).

const TONOS = {
  accent: (t) => t.accent,
  ok: (t) => t.success,
  alerta: (t) => t.live,
  mute: (t) => t.textMute,
};

export function colorEstadoPago(t, pago) {
  return (TONOS[tonoEstadoPago(pago)] || TONOS.accent)(t);
}

export default function BloquePago({ t, pago, textos, saldoEvento, espera, style }) {
  if (!pago) return null;
  const color = colorEstadoPago(t, pago);
  const estado = nombreEstadoPago(pago);
  // El nombre del estado ya trae la fecha («Pendiente - vence el 13/12/2026»);
  // la fecha suelta es el respaldo para cuando el servidor no la mandó.
  const vence = pago.vence && !(estado || '').includes(formatDate(pago.vence))
    ? `Vence el ${formatDate(pago.vence)}`
    : null;
  const conTextos = hayQuePagar(pago) && !!textos;

  return (
    <Card t={t} style={{ padding: 16, ...(style || {}) }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.bodyMed, fontSize: 11, color: t.textMute, letterSpacing: 0.4 }}>
            {hayQuePagar(pago) ? 'A ABONAR' : 'IMPORTE'}
          </Text>
          {Number.isFinite(pago.importe) && (
            <Text style={{ fontFamily: F.mono, fontSize: 20, color: t.text, marginTop: 3 }}>
              {formatPesos(pago.importe)}
            </Text>
          )}
        </View>
        {!!estado && (
          <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: withAlpha(color, 0.14), maxWidth: '58%' }}>
            <Text style={{ fontFamily: F.bodyMed, fontSize: 11, color }}>{estado}</Text>
          </View>
        )}
      </View>

      {!!vence && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, marginTop: 8 }}>{vence}</Text>
      )}

      {!!espera && (
        <Text style={{ fontFamily: F.body, fontSize: 12, color: t.textMute, lineHeight: 18, marginTop: 8 }}>{espera}</Text>
      )}

      {Number.isFinite(saldoEvento) && (
        <Text style={{ fontFamily: F.body, fontSize: 12.5, color: t.text, lineHeight: 18, marginTop: 8 }}>
          Por este evento tenés {formatPesos(saldoEvento)} pendientes en total.
        </Text>
      )}

      {conTextos && (
        <>
          <Divider t={t} style={{ marginVertical: 14 }} />
          <TextoPago t={t} html={textos.mensajeHtml} plano={textos.mensaje} />
          {!!(textos.datosBancariosHtml || textos.datosBancarios) && (
            <>
              <Text style={{ fontFamily: F.bodyMed, fontSize: 11, color: t.textMute, letterSpacing: 0.4, marginTop: 14, marginBottom: 7 }}>
                DATOS PARA LA TRANSFERENCIA
              </Text>
              <TextoPago t={t} html={textos.datosBancariosHtml} plano={textos.datosBancarios} />
            </>
          )}
        </>
      )}
    </Card>
  );
}

// El HTML saneado si vino; si no, el mismo texto en plano, que la API manda
// siempre (un backend viejo, o un texto que el admin dejó sin formato).
function TextoPago({ t, html, plano }) {
  if (html) return <HtmlSimple html={html} t={t} />;
  if (!plano) return null;
  return (
    <Text style={{ fontFamily: F.body, fontSize: 13, color: t.text, lineHeight: 20 }}>{plano}</Text>
  );
}
