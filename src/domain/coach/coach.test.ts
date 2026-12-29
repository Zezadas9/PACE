import { describe, expect, it } from 'vitest';
import { referencesByIds, REFERENCES } from './references';
import { adapt, applyAdaptation } from './running';
import { screen } from './safety';

describe('screen', () => {
  it('encaminha para urgência sinais graves', () => {
    const verdict = screen('Tenho dor no peito quando corro');
    expect(verdict.level).toBe('emergency');
    expect(verdict.message).toContain('112');
  });

  it('encaminha sintomas e lesões para um profissional', () => {
    expect(screen('Torci o tornozelo, que treino faço?').level).toBe('clinical');
    expect(screen('Estou grávida, posso treinar?').level).toBe('clinical');
  });

  it('deixa passar uma pergunta normal', () => {
    expect(screen('Cria-me um treino de pernas de 45 minutos').level).toBe('none');
  });
});

describe('referências', () => {
  it('não devolve citações inexistentes', () => {
    expect(referencesByIds(['who-2020', 'inventada-2030'])).toHaveLength(1);
  });

  it('tem fonte verificável em todas as entradas', () => {
    for (const reference of REFERENCES) {
      expect(reference.url).toMatch(/^https?:\/\//);
      expect(reference.supports.length).toBeGreaterThan(20);
    }
  });
});

describe('adapt', () => {
  it('não mexe com uma sessão só', () => {
    expect(adapt([{ difficulty: 'hard', rpe: 9 }]).direction).toBe('hold');
  });

  it('baixa depois de duas sessões difíceis', () => {
    const adaptation = adapt([
      { difficulty: 'hard', rpe: 9 },
      { difficulty: 'hard', rpe: 9 },
    ]);
    expect(adaptation.direction).toBe('easier');
    expect(adaptation.factor).toBeLessThan(1);
  });

  it('sobe depois de duas fáceis, mas dentro do limite', () => {
    const adaptation = adapt([
      { difficulty: 'easy', rpe: 3 },
      { difficulty: 'easy', rpe: 2 },
    ]);
    expect(adaptation.direction).toBe('harder');
    expect(adaptation.factor).toBeLessThanOrEqual(1.1);
  });
});

describe('applyAdaptation', () => {
  const sessions = [
    { targetDistanceM: null, segments: [{ runSec: 60, walkSec: 120, repeats: 8 }] },
    { targetDistanceM: 5000, segments: [] },
    { targetDistanceM: null, segments: [] },
  ];

  it('baixa também as sessões de intervalos', () => {
    const eased = applyAdaptation(sessions, adapt([
      { difficulty: 'hard', rpe: null }, { difficulty: 'hard', rpe: null },
    ]), 0);
    expect(eased[0]?.segments[0]?.repeats).toBeLessThan(8);
    expect(eased[1]?.targetDistanceM).toBeLessThan(5000);
  });

  it('não mexe no que já passou', () => {
    const eased = applyAdaptation(sessions, adapt([
      { difficulty: 'hard', rpe: null }, { difficulty: 'hard', rpe: null },
    ]), 2);
    expect(eased[0]?.segments[0]?.repeats).toBe(8);
    expect(eased[1]?.targetDistanceM).toBe(5000);
  });

  it('nunca deixa uma sessão a menos de três repetições', () => {
    const tiny = [{ targetDistanceM: null, segments: [{ runSec: 60, walkSec: 120, repeats: 3 }] }];
    const eased = applyAdaptation(tiny, adapt([
      { difficulty: 'hard', rpe: null }, { difficulty: 'hard', rpe: null },
    ]), 0);
    expect(eased[0]?.segments[0]?.repeats).toBe(3);
  });
});
