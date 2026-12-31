/**
 * PACE — o filtro que corre antes de qualquer resposta.
 *
 * O assistente não diagnostica e não trata. Quando a mensagem tem sinais de um
 * problema clínico, a resposta certa é dizer isso e encaminhar — não é uma
 * versão mais cuidadosa do conselho de treino.
 *
 * Os termos abaixo são propositadamente amplos. Um falso positivo custa uma
 * frase a mais a mandar procurar ajuda; um falso negativo custa muito mais.
 */

import { t } from '../../i18n';

export type SafetyLevel = 'none' | 'clinical' | 'emergency';

export interface SafetyVerdict {
  level: SafetyLevel;
  /** O termo que disparou, para a resposta poder ser específica. */
  trigger: string | null;
  message: string;
}

/** Sinais que pedem ajuda imediata, não uma consulta marcada. */
const EMERGENCY = [
  'dor no peito', 'dor de peito', 'aperto no peito', 'falta de ar', 'desmaio', 'desmaiei',
  'perdi os sentidos', 'sangue', 'nao consigo respirar', 'não consigo respirar',
  'batimento irregular', 'palpitacoes', 'palpitações', 'dormencia num lado',
  'dormência num lado', 'fala arrastada',
  // inglês
  'chest pain', 'chest tightness', 'tight chest', 'short of breath', 'shortness of breath', 'can\'t breathe',
  'cannot breathe', 'fainted', 'fainting', 'passed out', 'blood', 'bleeding', 'irregular heartbeat', 'palpitations',
  'numb on one side', 'slurred speech',
  // espanhol
  'dolor en el pecho', 'dolor de pecho', 'presión en el pecho', 'presion en el pecho', 'falta de aire',
  'no puedo respirar', 'desmayo', 'me desmayé', 'me desmaye', 'perdí el conocimiento', 'perdi el conocimiento',
  'sangre', 'palpitaciones', 'habla arrastrada',
  // francês
  'douleur à la poitrine', 'douleur a la poitrine', 'douleur dans la poitrine', 'mal à la poitrine',
  'mal a la poitrine', 'essoufflé au repos', 'du mal à respirer', 'du mal a respirer', 'n\'arrive pas à respirer',
  'n\'arrive pas a respirer', 'évanoui', 'evanoui', 'évanouie', 'evanouie', 'malaise', 'perdu connaissance',
  'sang', 'palpitations cardiaques', 'engourdi d\'un côté',
];

/** Sinais de que a resposta pertence a um profissional de saúde. */
const CLINICAL = [
  'lesao', 'lesão', 'lesionado', 'lesionei', 'rompi', 'rotura', 'fratura', 'fraturei',
  'entorse', 'torci', 'dor', 'doi', 'dói', 'inflama', 'tendinite', 'hernia', 'hérnia',
  'ciatica', 'ciática', 'cirurgia', 'operado', 'fisioterapia', 'medicamento', 'medicacao',
  'medicação', 'comprimidos', 'diabetes', 'hipertensao', 'hipertensão', 'tensao alta',
  'tensão alta', 'gravida', 'grávida', 'gravidez', 'tonturas', 'tontura', 'enjoos',
  'febre', 'anemia', 'tiroide', 'tiroide', 'distúrbio alimentar', 'disturbio alimentar',
  'anorexia', 'bulimia', 'depressao', 'depressão', 'ansiedade severa',
  // inglês
  'injury', 'injured', 'torn', 'fracture', 'fractured', 'broken bone', 'sprain', 'sprained', 'pain', 'hurts',
  'inflammation', 'tendonitis', 'hernia', 'sciatica', 'surgery', 'physiotherapy', 'physical therapy', 'medication',
  'pills', 'hypertension', 'high blood pressure', 'pregnant', 'pregnancy', 'dizzy', 'dizziness', 'nausea', 'fever',
  'anaemia', 'thyroid', 'eating disorder', 'depression',
  // espanhol
  'lesión', 'lesion', 'lesionado', 'lesionada', 'rotura', 'fractura', 'esguince', 'dolor', 'duele', 'inflamación',
  'inflamacion', 'cirugía', 'cirugia', 'operación', 'fisioterapeuta', 'medicación', 'medicacion', 'pastillas',
  'hipertensión', 'hipertension', 'tensión alta', 'tension alta', 'embarazada', 'embarazo', 'mareos', 'mareo',
  'náuseas', 'nauseas', 'fiebre', 'tiroides', 'trastorno alimentario', 'depresión', 'depresion',
  // francês
  'blessure', 'blessé', 'blessée', 'blesse', 'déchirure', 'dechirure', 'fracturé', 'entorse', 'douleur', 'mal au',
  'inflammation', 'tendinite', 'hernie', 'sciatique', 'chirurgie', 'opération', 'kinésithérapeute', 'kiné',
  'médicament', 'médicaments', 'medicament', 'medicaments', 'diabète', 'diabete', 'enceinte', 'grossesse',
  'vertiges', 'vertige', 'nausées', 'nausees', 'fièvre', 'fievre', 'anémie', 'anemie', 'thyroïde', 'thyroide',
  'trouble alimentaire', 'boulimie', 'anorexie', 'dépression',
];

function normalize(message: string): string {
  return message.toLowerCase().replace(/\s+/g, ' ').trim();
}

/**
 * Um termo encontrado como palavra, e nao como pedaco de outra.
 *
 * A procura era por pedaco, e "dor" esta dentro de "dormido". Quem
 * perguntasse "como tenho dormido?" recebia o encaminhamento clinico — a
 * resposta certa para uma dor, e absurda para uma pergunta sobre sono. O
 * mesmo valia para "dorso" e para "adormecer".
 *
 * As letras acentuadas contam como letras: sem isso, "doi" partia-se em duas
 * palavras e voltava a ser encontrada dentro de qualquer coisa.
 */
function mentions(text: string, term: string): boolean {
  const split = (value: string): string =>
    ` ${value.replace(/[^0-9a-zà-ÿ]+/g, ' ').trim()} `;
  return split(text).includes(split(term));
}

export function screen(message: string): SafetyVerdict {
  const text = normalize(message);

  const urgent = EMERGENCY.find((term) => mentions(text, term));
  if (urgent) {
    return {
      level: 'emergency',
      trigger: urgent,
      message:
        t('Isto pode ser urgente e eu não tenho como avaliar. Se estás a sentir isso agora, liga 112 ou dirige-te a um serviço de urgência. Não faço recomendações de treino nem de alimentação enquanto isto não estiver visto.'),
    };
  }

  const clinical = CLINICAL.find((term) => mentions(text, term));
  if (clinical) {
    return {
      level: 'clinical',
      trigger: clinical,
      message:
        t('Isto é terreno clínico e eu não sou o sítio certo: não diagnostico nem prescrevo. Fala com o teu médico ou com um fisioterapeuta — com um exame e o teu historial, a resposta deles vale muito mais do que qualquer coisa que eu calcule daqui. Posso ajudar com o resto quando quiseres.'),
    };
  }

  return { level: 'none', trigger: null, message: '' };
}

/** O travão do ajuste automático: o máximo que uma semana sobe em relação à anterior. */
export const LIMITS = {
  weeklyVolumeIncrease: 0.1,
} as const;
