/**
 * O dia das imagens das lojas: quinta-feira, 14 de janeiro, 18:20 em Lisboa.
 *
 * Com o dia fixo, fazer as imagens outra vez dá as mesmas. Serve aos dados
 * inventados, ao Worker de testes e ao browser, para os três dizerem o mesmo.
 */

const START = Date.parse('2027-01-14T18:20:00Z');
const RealDate = Date;
const offset = START - RealDate.now();

function shift(offset) {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...values) { if (values.length === 0) super(Real.now() + offset); else super(...values); }
    static now() { return Real.now() + offset; }
  };
}

if (typeof module !== 'undefined') module.exports = { offset, shift, install: () => shift(offset) };
