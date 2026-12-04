import {
  ESTADOS_IMPAGOS, nombreEstadoPago, tonoEstadoPago, hayQuePagar,
  formatPesos, saldoDelEvento, textoEspera,
} from '../src/pagoInscripcion';

// El costo de la inscripción y su estado de pago (plan del backend
// `docs/plan-pago-en-alta.md`). Lo que estos tests fijan es qué se le dice al
// socio en cada estado y cuándo el total del evento agrega algo.
describe('pago de una inscripción', () => {
  describe('el nombre del estado', () => {
    test('manda el que escribe el servidor, con su fecha y sus montos', () => {
      // Es la redacción oficial: la app no la rearma.
      expect(nombreEstadoPago({ estado: 'pendiente', estadoNombre: 'Pendiente - vence el 13/12/2026' }))
        .toBe('Pendiente - vence el 13/12/2026');
      expect(nombreEstadoPago({ estado: 'pago_menor', estadoNombre: 'Parcial (abonado $ 1.000,00 de $ 1.255,50)' }))
        .toBe('Parcial (abonado $ 1.000,00 de $ 1.255,50)');
    });

    test('`fuera_de_control` es una pendiente sin fecha, y el servidor no le pone nombre', () => {
      // `PagoInscripcion::EstadoNombre` no cubre ese estado y devuelve ''.
      expect(nombreEstadoPago({ estado: 'fuera_de_control', estadoNombre: null })).toBe('Pendiente de pago');
    });

    test('sin pago no hay nada que decir', () => {
      expect(nombreEstadoPago(null)).toBeNull();
    });

    test('un estado que la app no conoce no inventa texto', () => {
      expect(nombreEstadoPago({ estado: 'algo_nuevo', estadoNombre: null })).toBeNull();
    });
  });

  describe('el tono', () => {
    test('rojo lo vencido, verde lo cobrado, apagado lo que no depende del socio', () => {
      expect(tonoEstadoPago({ estado: 'vencida' })).toBe('alerta');
      expect(tonoEstadoPago({ estado: 'pagada' })).toBe('ok');
      expect(tonoEstadoPago({ estado: 'bonificada' })).toBe('ok');
      expect(tonoEstadoPago({ estado: 'a_confirmar' })).toBe('mute');
      expect(tonoEstadoPago({ estado: 'pendiente' })).toBe('accent');
    });
  });

  describe('cuándo se piden los datos bancarios', () => {
    test('en los estados con plata esperada, y en ningún otro', () => {
      ESTADOS_IMPAGOS.forEach((estado) => expect(hayQuePagar({ estado })).toBe(true));
      expect(hayQuePagar({ estado: 'pagada' })).toBe(false);
      expect(hayQuePagar({ estado: 'bonificada' })).toBe(false);
      // El importe lo confirma la ACCC: pedirle una transferencia sería pedirle
      // que pague un número que todavía no existe.
      expect(hayQuePagar({ estado: 'a_confirmar' })).toBe(false);
      expect(hayQuePagar(null)).toBe(false);
    });
  });

  describe('los pesos', () => {
    test('punto de miles y coma de centavos, como la web', () => {
      // `number_format($c / 100, 2, ',', '.')` de ContabilidadInscripciones.
      expect(formatPesos(125500.5)).toBe('$ 125.500,50');
      expect(formatPesos(1255.5)).toBe('$ 1.255,50');
      expect(formatPesos(3500)).toBe('$ 3.500,00');
      expect(formatPesos(0)).toBe('$ 0,00');
      expect(formatPesos(999)).toBe('$ 999,00');
      expect(formatPesos(1000000.07)).toBe('$ 1.000.000,07');
    });

    test('un centavo no se pierde por el redondeo del float', () => {
      expect(formatPesos(0.1 + 0.2)).toBe('$ 0,30');
    });

    test('lo que no es número no se pinta', () => {
      expect(formatPesos(null)).toBe('');
      expect(formatPesos(undefined)).toBe('');
      expect(formatPesos(NaN)).toBe('');
    });
  });

  describe('el total del evento', () => {
    const conSaldo = (saldo) => ({ saldo, mostrar: { saldo: true, textos: true, espera: false } });

    test('con dos inscripciones, el total dice algo que las filas no dicen', () => {
      expect(saldoDelEvento(conSaldo(2000), [1000, 1000])).toBe(2000);
    });

    test('con una sola, repetiría su importe: no se muestra (D-2)', () => {
      expect(saldoDelEvento(conSaldo(1000), [1000])).toBeNull();
    });

    test('con un pago parcial el saldo es menor que el importe, y tampoco suma', () => {
      expect(saldoDelEvento(conSaldo(255.5), [1255.5])).toBeNull();
    });

    test('se respeta el `mostrar` del servidor y no se recalcula', () => {
      expect(saldoDelEvento({ saldo: 2000, mostrar: { saldo: false } }, [1000, 1000])).toBeNull();
    });

    test('sin saldo, sin a_abonar o con importes desconocidos no rompe', () => {
      expect(saldoDelEvento(conSaldo(0), [])).toBeNull();
      expect(saldoDelEvento(null, [1000])).toBeNull();
      expect(saldoDelEvento(conSaldo(2000), [null, undefined])).toBe(2000);
    });
  });

  describe('la lista de espera', () => {
    test('cuenta las pruebas y su monto, y aclara que no suman', () => {
      const texto = textoEspera({ pruebasEnEspera: 1, enEspera: 1000, mostrar: { espera: true } });
      expect(texto).toContain('1 prueba en lista de espera');
      expect(texto).toContain('$ 1.000,00');
      expect(texto).toContain('no se suman');
    });

    test('más de una va en plural', () => {
      expect(textoEspera({ pruebasEnEspera: 3, enEspera: 300, mostrar: { espera: true } }))
        .toContain('3 pruebas en lista de espera');
    });

    test('con el monto desconocido se avisa igual que hay pruebas', () => {
      // `en_espera: null`: inscripciones de antes de la sobretasa, sin precio
      // por prueba. Se sabe que hay, no cuánto.
      const texto = textoEspera({ pruebasEnEspera: 2, enEspera: null, mostrar: { espera: true } });
      expect(texto).toContain('2 pruebas en lista de espera');
      expect(texto).not.toContain('$');
    });

    test('sin el aviso del servidor, o sin pruebas, no se dice nada', () => {
      expect(textoEspera({ pruebasEnEspera: 1, enEspera: 10, mostrar: { espera: false } })).toBeNull();
      expect(textoEspera({ pruebasEnEspera: 0, mostrar: { espera: true } })).toBeNull();
      expect(textoEspera(null)).toBeNull();
    });
  });
});
