import { describe, expect, it } from 'vitest';
import { plain, sportOf, workoutFacts, workoutKind } from './sport';

const sport = (title: string, type: Parameters<typeof sportOf>[0]['type'] = 'sport') =>
  sportOf({ title, type });

describe('plain', () => {
  it('tira acentos e maiúsculas', () => {
    expect(plain('Ténis — Técnica')).toBe(' tenis tecnica ');
  });

  it('deixa espaço à volta, para as palavras não colarem', () => {
    expect(plain('Futebol')).toBe(' futebol ');
  });
});

describe('sportOf', () => {
  it('lê o desporto do título', () => {
    expect(sport('Basquetebol — Técnica + Físico')).toBe('basketball');
    expect(sport('Treino de futebol')).toBe('football');
    expect(sport('Ténis de meia hora')).toBe('tennis');
    expect(sport('Aula de dança')).toBe('dance');
    expect(sport('Natação — série longa')).toBe('swimming');
  });

  it('não confunde ténis de mesa com ténis', () => {
    expect(sport('Ténis de mesa ao sábado')).toBe('tabletennis');
    expect(sport('Ping pong')).toBe('tabletennis');
  });

  it('hóquei em patins é hóquei, não patinagem', () => {
    expect(sport('Hóquei em patins')).toBe('hockey');
  });

  it('apanha a palavra dentro de uma maior', () => {
    expect(sport('BASQUETE com os amigos')).toBe('basketball');
    expect(sport('Ciclismo de estrada')).toBe('cycling');
  });

  it('cai no tipo do treino quando o título não diz nada', () => {
    expect(sport('Força A', 'strength')).toBe('strength');
    expect(sport('Terça-feira', 'hiit')).toBe('hiit');
    expect(sport('Sessão leve', 'pilates')).toBe('pilates');
    expect(sport('Segunda de manhã', 'mobility')).toBe('mobility');
  });

  it('um treino desportivo sem desporto reconhecido fica genérico', () => {
    expect(sport('Treino do clube')).toBe('generic');
    expect(sport('Sessão livre', 'other')).toBe('generic');
  });

  it('lê também as etiquetas', () => {
    expect(sportOf({ title: 'Quarta', type: 'sport', tags: ['Voleibol'] })).toBe('volleyball');
  });

  it('o título ganha ao tipo, porque é o que a pessoa lê', () => {
    expect(sport('Preparação para o surf', 'functional')).toBe('surf');
  });
});

describe('o que se diz de um treino', () => {
  it('troca "Desportivo" e "Outro" pelo desporto do título', () => {
    expect(workoutKind({ title: 'Ténis com a Ana', type: 'other' })).toBe('Ténis');
    expect(workoutKind({ title: 'Aula de dança', type: 'sport' })).toBe('Dança');
    expect(workoutKind({ title: 'Qualquer coisa', type: 'other' })).toBe('Treino');
    expect(workoutKind({ title: 'Pernas', type: 'strength' })).toBe('Musculação');
  });

  it('nunca diz "0 exercícios"', () => {
    expect(workoutFacts(0, 30)).toEqual(['30 min']);
    expect(workoutFacts(1, null)).toEqual(['1 exercício']);
    expect(workoutFacts(8, 45)).toEqual(['8 exercícios', '45 min']);
  });
});

describe('os desportos noutras línguas', () => {
  it.each([
    ['Table tennis', 'tabletennis'], ['Tennis de table', 'tabletennis'], ['Fútbol con amigos', 'football'], ['Baloncesto', 'basketball'],
    ['Swimming', 'swimming'], ['Natation', 'swimming'], ['Sortie à vélo', 'cycling'], ['Treino de velocidade', 'strength'],
    ['Escalade', 'climbing'], ['Mountain climbers', 'strength'], ['Morning run', 'running'], ['Course à pied', 'running'],
    ['Evening walk', 'walking'], ['Boxeo', 'boxing'], ['Skipping rope', 'strength'],
  ])('%s é %s', (title, id) => {
    expect(sportOf({ title, type: 'strength' })).toBe(id);
  });
});
