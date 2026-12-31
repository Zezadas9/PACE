/** Os números de uma publicação, escritos na língua e nas unidades de quem a vê. */

import type { DistanceUnit, WeightUnit } from '../../core/types';
import * as format from '../../core/utils/format';
import { mass } from '../../core/utils/units';
import { ZONE_LABELS } from '../../domain/moves/catalog';
import { zonesByWork, type Post, type PostPart } from '../../domain/post';
import { locale, t } from '../../i18n';

export interface Units { distance: DistanceUnit; weight: WeightUnit }

export interface Figure { part: PostPart; value: string; unit: string; label: string }

export const PART_LABELS: Record<PostPart, string> = {
  route: t('Percurso'), muscles: t('Músculos'), load: t('Carga'), distance: t('Distância'),
  duration: t('Duração'), pace: t('Ritmo'), splits: t('Ritmo por km'), elevation: t('Subida'), sets: t('Séries'),
};

/** "5:06", sempre por quilómetro: são os quilómetros que se contam. */
export const splitText = (seconds: number): string => format.pace(seconds, 'km').replace(/ .*/, '');

/** "1:05:30" ou "42:10". Num cartaz, o relógio lê-se melhor do que "1h 5m". */
function clock(seconds: number): string {
  const total = Math.round(seconds);
  const [hours, minutes, rest] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const two = (value: number): string => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${two(minutes)}:${two(rest)}` : `${minutes}:${two(rest)}`;
}

/** Um registo feito à mão só sabe os minutos: os segundos eram inventados. */
function time(seconds: number): Pick<Figure, 'value' | 'unit'> {
  if (seconds % 60 !== 0) return { value: clock(seconds), unit: '' };
  const minutes = seconds / 60;
  if (minutes < 60) return { value: String(minutes), unit: 'min' };
  return { value: `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, '0')}` : ''}`, unit: '' };
}

/** O último espaço separa o número da unidade: "10,2 km", "5:24 /km". */
function split(text: string): Pick<Figure, 'value' | 'unit'> {
  const at = text.lastIndexOf(' ');
  return at < 0 ? { value: text, unit: '' } : { value: text.slice(0, at), unit: text.slice(at + 1) };
}

/** "7 840": num cartaz, os milhares separam-se sempre, mesmo só com quatro algarismos. */
const grouped = (value: number): string => (
  Math.round(value).toLocaleString(locale(), { useGrouping: 'always' } as unknown as Intl.NumberFormatOptions).replace(/\s/g, ' '));

/** Os números todos, do que mais importa para o que menos importa. */
export function figuresOf(post: Post, units: Units): Figure[] {
  const figures: Array<Figure | null> = [
    post.distanceM === null ? null
      : { part: 'distance', ...split(format.distance(post.distanceM, units.distance)), label: t('Distância') },
    post.loadKg === null ? null
      : { part: 'load', value: grouped(mass.fromKg(post.loadKg, units.weight) ?? 0), unit: units.weight, label: t('Carga total') },
    post.durationSec === null ? null
      : { part: 'duration', ...time(post.durationSec), label: t('Duração') },
    post.paceSecPerKm === null ? null
      : { part: 'pace', ...split(format.pace(post.paceSecPerKm, units.distance)), label: t('Ritmo') },
    post.speedKmh === null ? null : {
      part: 'pace', label: t('Velocidade'),
      value: format.number(units.distance === 'mi' ? post.speedKmh / 1.609344 : post.speedKmh, 1), unit: `${units.distance}/h`,
    },
    post.elevationM === null ? null
      : { part: 'elevation', value: format.number(post.elevationM, 0), unit: 'm', label: t('Subida') },
    post.sets === null ? null
      : { part: 'sets', value: String(post.sets), unit: '', label: post.sets === 1 ? t('Série') : t('Séries') },
    // Sem carga nem distância, as repetições são o que melhor diz o que se fez.
    post.reps === null || post.loadKg !== null ? null
      : { part: 'sets', value: format.number(post.reps, 0), unit: '', label: t('Repetições') },
  ];
  return figures.filter((figure): figure is Figure => figure !== null);
}

/** "Peito · Tríceps · Ombros": os que trabalharam mais, e só esses. */
export function muscleNames(post: Post, count = 4): string[] {
  return zonesByWork(post.muscles).slice(0, count).map((zone) => ZONE_LABELS[zone]);
}
