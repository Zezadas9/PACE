/**
 * Os textos da App Store e da Google Play, nas quatro línguas.
 *
 *   node tools/lojas/textos.cjs            confirma que cabem no que as lojas aceitam
 *   node tools/lojas/textos.cjs <pasta>    escreve um ficheiro por língua, para copiar
 *
 * Só diz o que a PACE faz. `premium` só entra na descrição quando as compras da
 * Apple e da Google estiverem ligadas: até lá não há como assinar dentro das apps.
 */

const SITE = 'https://zezadas9.github.io/PACE';

const TEXTS = {
  pt: {
    locale: 'pt-PT',
    name: 'PACE: Treinos e Hábitos',
    subtitle: 'Corrida, comida e sono',
    short: 'Treinos, corridas, comida, sono e hábitos, com o teu dia num só ecrã.',
    keywords: 'ginásio,musculação,calorias,água,gps,ritmo,agenda,equipa,proteína,séries,peso,fitness,dieta',
    promo: 'Faz do treino uma story: os músculos que trabalhaste, a carga total ou o percurso da corrida, com as tuas fotos e vídeos. Ou publica só para a tua equipa.',
    description: `A PACE junta no mesmo sítio o treino, as corridas, a comida, o sono e os hábitos. Abres o dia de hoje e vês o que já fizeste e o que falta.

TREINOS
Monta os teus planos e escolhe o dia de cada um. Durante o treino, uma figura mostra como se faz cada exercício e uma voz acompanha-te, e podes desligá-la. No fim ficas com a carga total e os músculos que trabalhaste.

CORRIDAS E CAMINHADAS
Com o GPS, vês a distância, o ritmo de cada quilómetro e o desenho do percurso. A PACE mantém o ecrã ligado enquanto corres, porque com ele apagado o telemóvel pode parar o GPS.

COMIDA E ÁGUA
Regista o que comes com a tabela de alimentos ou com o código de barras. As calorias, a proteína, os hidratos, a gordura e a fibra somam-se sozinhos, ao lado das metas que escolheres.

SONO, HÁBITOS E AGENDA
Aponta as noites, marca os hábitos e vê tudo num calendário por dia, semana, mês ou ano. Um dia conta para a sequência quando fazes pelo menos uma coisa, e há folgas para os dias em que não dá.

EQUIPA
Convida quem treina contigo. Os km de toda a gente somam-se até percorrerem o vosso país de ponta a ponta.

PUBLICAR
Transforma um treino numa imagem ou num vídeo, com a tua foto por trás. Serve para uma story ou só para a tua equipa, e tu escolhes o que aparece.`,
    premium: `TREINADOR COM IA (SUBSCRIÇÃO OPCIONAL)
A PACE Premium e a PACE Max juntam um treinador com IA. Monta treinos e planos de corrida, estima as calorias de uma fotografia do prato e responde com os dados que lhe deixares ver. Cada versão tem um número de perguntas por mês, e nada muda nos teus registos sem confirmares. A IA pode enganar-se. O resto da PACE é grátis.`,
    ending: `OS TEUS DADOS
Sem anúncios e sem conta obrigatória. O que registas fica no teu telemóvel, e só sai o que for preciso para aquilo que usares, como a conta, a equipa ou a procura de alimentos.

A PACE não é um dispositivo médico e não substitui o conselho de profissionais de saúde.`,
    news: 'A primeira versão da PACE.',
    privacy: `${SITE}/legal/pt/privacidade.html`, terms: `${SITE}/legal/pt/termos.html`, erase: `${SITE}/legal/pt/apagar-conta.html`,
  },
  en: {
    locale: 'en-GB',
    name: 'PACE: Workouts & Habits',
    subtitle: 'Running, food and sleep',
    short: 'Workouts, runs, food, sleep and habits, with your day on one screen.',
    keywords: 'gym,strength,calories,water,gps,tracker,planner,team,protein,sets,routine,weight,fitness,run,diary',
    promo: 'Turn a workout into a story: the muscles you trained, the total weight or the route of your run, with your own photos and videos. Or post it just to your team.',
    description: `PACE brings your training, runs, food, sleep and habits together. Open today and see what you’ve done and what’s left.

WORKOUTS
Build your plans and choose a day for each one. While you train, a figure shows how each exercise is done, and a voice keeps you company, which you can turn off. At the end you get the total weight and the muscles you worked.

RUNS AND WALKS
With GPS you see the distance, the pace of every kilometre and a drawing of your route. PACE keeps the screen on while you run, because with the screen off the phone can stop GPS.

FOOD AND WATER
Log what you eat from the food table or with the barcode. Calories, protein, carbs, fat and fibre add up on their own, next to the targets you choose.

SLEEP, HABITS AND AGENDA
Note down your nights, tick off your habits and see everything in a calendar by day, week, month or year. A day counts towards your streak when you do at least one thing, and there are days off for when you can’t.

TEAM
Invite the people you train with. Everyone’s kilometres add up until you’ve crossed your country from end to end.

POSTS
Turn a workout into an image or a video, with your own photo behind it. Use it as a story or keep it for your team, and choose what shows.`,
    premium: `AI COACH (OPTIONAL SUBSCRIPTION)
PACE Premium and PACE Max add an AI coach. It builds workouts and running plans, estimates the calories in a photo of your plate and answers using the data you let it see. Each version has a number of questions per month, and nothing changes in your records until you confirm it. AI can make mistakes. The rest of PACE is free.`,
    ending: `YOUR DATA
No ads and no account required. What you log stays on your phone, and only what’s needed for the things you use leaves it, such as the account, the team or the food search.

PACE is not a medical device and does not replace the advice of health professionals.`,
    news: 'The first version of PACE.',
    privacy: `${SITE}/legal/en/privacy.html`, terms: `${SITE}/legal/en/terms.html`, erase: `${SITE}/legal/en/delete-account.html`,
  },
  es: {
    locale: 'es-ES',
    name: 'PACE: Entrenos y Hábitos',
    subtitle: 'Correr, comida y sueño',
    short: 'Entrenos, carreras, comida, sueño y hábitos, con tu día en una pantalla.',
    keywords: 'gimnasio,fuerza,calorías,agua,gps,ritmo,agenda,equipo,proteína,series,rutina,peso,fitness,dieta',
    promo: 'Haz del entreno una story: los músculos que has trabajado, la carga total o el recorrido de la carrera, con tus fotos y vídeos. O publícalo solo para tu equipo.',
    description: `PACE reúne en un mismo sitio los entrenos, las carreras, la comida, el sueño y los hábitos. Abres el día de hoy y ves lo que ya has hecho y lo que falta.

ENTRENOS
Monta tus planes y elige el día de cada uno. Durante el entreno, una figura muestra cómo se hace cada ejercicio y una voz te acompaña, y puedes apagarla. Al final tienes la carga total y los músculos que has trabajado.

CARRERAS Y CAMINATAS
Con el GPS ves la distancia, el ritmo de cada kilómetro y el dibujo del recorrido. PACE mantiene la pantalla encendida mientras corres, porque con la pantalla apagada el móvil puede parar el GPS.

COMIDA Y AGUA
Registra lo que comes con la tabla de alimentos o con el código de barras. Las calorías, la proteína, los hidratos, la grasa y la fibra se suman solos, junto a las metas que elijas.

SUEÑO, HÁBITOS Y AGENDA
Apunta las noches, marca los hábitos y míralo todo en un calendario por día, semana, mes o año. Un día cuenta para la racha cuando haces al menos una cosa, y hay descansos para los días en que no se puede.

EQUIPO
Invita a quien entrena contigo. Los km de todo el equipo se suman hasta recorrer vuestro país de punta a punta.

PUBLICAR
Convierte un entreno en una imagen o en un vídeo, con tu foto detrás. Sirve para una story o solo para tu equipo, y tú eliges lo que aparece.`,
    premium: `ENTRENAMIENTO CON IA (SUSCRIPCIÓN OPCIONAL)
PACE Premium y PACE Max añaden ayuda con IA para entrenar. Monta entrenos y planes de carrera, estima las calorías de una foto del plato y responde con los datos que le dejes ver. Cada versión tiene un número de preguntas al mes, y nada cambia en tus registros sin que lo confirmes. La IA puede equivocarse. El resto de PACE es gratis.`,
    ending: `TUS DATOS
Sin anuncios y sin cuenta obligatoria. Lo que registras se queda en tu móvil, y solo sale lo necesario para lo que uses, como la cuenta, el equipo o la búsqueda de alimentos.

PACE no es un producto sanitario y no sustituye el consejo de profesionales de la salud.`,
    news: 'La primera versión de PACE.',
    privacy: `${SITE}/legal/es/privacidad.html`, terms: `${SITE}/legal/es/terminos.html`, erase: `${SITE}/legal/es/borrar-cuenta.html`,
  },
  fr: {
    locale: 'fr-FR',
    name: 'PACE : Sport et Habitudes',
    subtitle: 'Course, repas et sommeil',
    short: 'Séances, courses, repas, sommeil et habitudes : ta journée sur un écran.',
    keywords: 'musculation,muscu,calories,eau,gps,allure,agenda,équipe,protéines,séries,poids,fitness,running',
    promo: 'Ton entraînement en story : les muscles travaillés, la charge totale ou le tracé de ta course, avec tes photos et tes vidéos. Ou publie-le seulement pour ton équipe.',
    description: `PACE réunit au même endroit l’entraînement, la course, les repas, le sommeil et les habitudes. Ouvre la journée et vois ce qui est fait et ce qui reste.

SÉANCES
Compose tes plans et choisis le jour de chacun. Pendant la séance, une figure montre comment faire chaque exercice et une voix t’accompagne, et tu peux la couper. À la fin, tu as la charge totale et les muscles travaillés.

COURSE ET MARCHE
Avec le GPS, tu vois la distance, l’allure de chaque kilomètre et le dessin du parcours. PACE garde l’écran allumé pendant la course, car avec l’écran éteint le téléphone peut arrêter le GPS.

REPAS ET EAU
Note ce que tu manges avec la table des aliments ou le code-barres. Calories, protéines, glucides, lipides et fibres s’additionnent tout seuls, à côté des cibles que tu choisis.

SOMMEIL, HABITUDES ET AGENDA
Note tes nuits, coche tes habitudes et vois tout dans un calendrier par jour, semaine, mois ou année. Un jour compte pour la série dès que tu fais au moins une chose, et il y a des jours de repos quand ce n’est pas possible.

ÉQUIPE
Invite les personnes avec qui tu t’entraînes. Les km de toute l’équipe s’additionnent jusqu’à traverser votre pays d’un bout à l’autre.

PUBLIER
Transforme une séance en image ou en vidéo, avec ta photo derrière. En story ou seulement pour ton équipe, et tu choisis ce qui apparaît.`,
    premium: `COACH IA (ABONNEMENT FACULTATIF)
PACE Premium et PACE Max ajoutent un coach IA. Il compose des séances et des plans de course, estime les calories d’une photo de ton assiette et répond avec les données que tu lui laisses voir. Chaque version a un nombre de questions par mois, et rien ne change dans tes notes sans ta confirmation. L’IA peut se tromper. Le reste de PACE est gratuit.`,
    ending: `TES DONNÉES
Sans publicité et sans compte obligatoire. Ce que tu notes reste sur ton téléphone, et seul le nécessaire en sort pour ce que tu utilises, comme le compte, l’équipe ou la recherche d’aliments.

PACE n’est pas un dispositif médical et ne remplace pas l’avis de professionnels de santé.`,
    news: 'La première version de PACE.',
    privacy: `${SITE}/legal/fr/confidentialite.html`, terms: `${SITE}/legal/fr/conditions.html`, erase: `${SITE}/legal/fr/supprimer-compte.html`,
  },
};

const bytes = (text) => Buffer.byteLength(text, 'utf8');
const letters = (text) => [...text].length;
/** O que vai para a loja. `premium` é o parágrafo da IA, só com as compras ligadas. */
const full = ({ description, premium, ending }, purchases = false) => [description, ...(purchases ? [premium] : []), ending].join('\n\n');

/** Os limites das lojas. As palavras-chave da Apple contam-se em bytes: "á" são dois. */
const LIMITS = [
  ['name', 'Nome (Apple e Google)', 30, letters], ['subtitle', 'Subtítulo (Apple)', 30, letters],
  ['short', 'Descrição curta (Google)', 80, letters], ['promo', 'Texto promocional (Apple)', 170, letters],
  ['keywords', 'Palavras-chave (Apple)', 100, bytes],
];

function check() {
  const wrong = [];
  for (const [lang, text] of Object.entries(TEXTS)) {
    for (const [key, label, limit, size] of [...LIMITS, ['full', 'Descrição', 4000, letters]]) {
      const used = size(key === 'full' ? full(text, true) : text[key]);
      if (used > limit) wrong.push(`${lang}: ${label} tem ${used}, e o limite é ${limit}`);
    }
  }
  return wrong;
}

module.exports = { TEXTS, LIMITS, full, check };

if (require.main === module) {
  const wrong = check();
  if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
  const folder = process.argv[2];
  for (const [lang, text] of Object.entries(TEXTS)) {
    console.log(lang, LIMITS.map(([key, , limit, size]) => `${key} ${size(text[key])}/${limit}`).join(' · '), `· descrição ${letters(full(text, true))}/4000`);
    if (!folder) continue;
    const { mkdirSync, writeFileSync } = require('node:fs');
    mkdirSync(folder, { recursive: true });
    writeFileSync(`${folder}/${lang}.txt`, [
      ...LIMITS.map(([key, label]) => `${label}\n${text[key]}`),
      `Descrição (Apple e Google)\n${full(text)}`,
      `Só com as compras ligadas: junta isto à descrição, antes dos dados\n${text.premium}`,
      `Novidades\n${text.news}`,
      `Privacidade\n${text.privacy}`, `Apagar a conta (Google)\n${text.erase}`, `Termos\n${text.terms}`,
    ].join('\n\n---\n\n') + '\n');
  }
}
