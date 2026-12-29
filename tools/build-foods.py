"""A tabela de alimentos comuns, a partir do USDA National Nutrient Database SR28.

A base e do dominio publico. Usar: python3 -I tools/build-foods.py <pasta>, com
FOOD_DES.txt, NUT_DATA.txt e WEIGHT.txt la dentro (saem do sr28asc.zip).
"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
src = Path(sys.argv[1])

def rows(name):
    for line in (src / name).read_text('latin-1').splitlines():
        yield [cell.strip('~') for cell in line.split('^')]

descs = {r[0]: r[2] for r in rows('FOOD_DES.txt')}
WANTED = {'208': 'kcal', '203': 'protein', '205': 'carbs', '204': 'fat', '291': 'fiber'}
nutrients, weights = {}, {}
for r in rows('NUT_DATA.txt'):
    if r[1] in WANTED: nutrients.setdefault(r[0], {})[WANTED[r[1]]] = float(r[2])
for r in rows('WEIGHT.txt'):
    weights.setdefault(r[0], []).append((float(r[2]), r[3], float(r[4])))

num = lambda v: None if v is None else round(v, 1)
ML = {'cup': 236.588, 'fl oz': 29.5735, 'tbsp': 14.7868, 'tablespoon': 14.7868}
out, seen, problems = [], set(), []
for line in (HERE / 'foods.txt').read_text('utf-8').splitlines():
    if not line.strip() or line.startswith('#'): continue
    code, name, also, unit, liquid = ([c.strip() for c in line.split('|')] + [''] * 5)[:5]
    if code not in descs: problems.append(f'{code} nao existe ({name})'); continue
    if name in seen: problems.append(f'{name} repetido')
    seen.add(name)
    n = nutrients.get(code, {})
    carbs, fiber = n.get('carbs'), n.get('fiber')
    # Nos EUA os hidratos incluem a fibra; num rotulo europeu, nao.
    if carbs is not None and fiber is not None: carbs = max(0.0, carbs - fiber)
    per_unit = per_ml = None
    if unit.startswith('='): per_unit = float(unit[1:])
    elif unit:
        hit = next((g / a for a, d, g in weights.get(code, []) if re.search(unit, d, re.I)), None)
        if hit is None: problems.append(f'{code} {name}: sem medida /{unit}/ em {[d for _, d, _ in weights.get(code, [])]}')
        else: per_unit = round(hit, 1)
    if liquid == 'L':
        hit = next((g / a / ML[m] for a, d, g in weights.get(code, []) for m in ML if d.lower().startswith(m)), None)
        if hit is None: problems.append(f'{code} {name}: sem volume em {[d for _, d, _ in weights.get(code, [])]}')
        else: per_ml = round(hit, 3)
    out.append([code, name, also, num(n.get('kcal')), num(n.get('protein')), num(carbs), num(n.get('fat')), num(fiber), per_unit, per_ml])
    if '-v' in sys.argv: print(code, name, '<=', descs[code][:70], out[-1][3:])

for p in problems: print('!!', p)
if problems: sys.exit(1)
body = '\n'.join('  ' + json.dumps(row, ensure_ascii=False) + ',' for row in out)
(HERE.parent / 'src/domain/foodTableData.ts').write_text(f"""/**
 * GERADO por tools/build-foods.py a partir do USDA SR28. Nao editar a mao.
 *
 * codigo, nome, outras palavras, kcal, proteina, hidratos, gordura, fibra (por
 * 100 g), gramas de uma unidade, gramas de um mililitro.
 */
export type FoodRow = readonly [
  string, string, string,
  number | null, number | null, number | null, number | null, number | null,
  number | null, number | null,
];

export const FOOD_ROWS: readonly FoodRow[] = [
{body}
];
""", 'utf-8')
print(len(out), 'alimentos')
