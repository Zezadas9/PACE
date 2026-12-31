import type { LegalTexts } from './index';

const texts: LegalTexts = {
  updated: 'Atualizado a {0}',
  help: 'página de ajuda da PACE',
  docs: {
    privacidade: {
      title: 'Privacidade',
      intro: 'A PACE guarda o teu dia no teu telemóvel. Aqui está o que sai de lá, para onde vai, e como o apagas.',
      sections: [
        {
          title: 'Quem é responsável',
          body: [
            'Quem faz a PACE e responde pelos teus dados é {nome}.',
            'Para qualquer assunto sobre os teus dados, escreve-nos: {contacto}.',
          ],
        },
        {
          title: 'O que fica no teu telemóvel',
          body: [
            'O perfil, os treinos, os percursos, as refeições, o sono, os hábitos, as medidas, as fotografias e as conversas com a IA ficam guardados no telemóvel. Se não usares conta, IA, equipa nem avisos, nada disto sai de lá.',
            'O GPS só é usado quando preparas ou fazes uma atividade.',
            'A PACE não tem anúncios, não vende dados e não usa ferramentas que sigam o que fazes.',
          ],
        },
        {
          title: 'O que sai do telemóvel, e quando',
          body: [[
            '**Conta, se criares uma.** Uma cópia do que registas, menos as fotografias do corpo. É cifrada no telemóvel com o código da tua conta, e a PACE não a consegue ler.',
            '**Recuperação por email, se a ligares.** Uma cópia cifrada do código da tua conta, para to podermos devolver. O teu email não fica guardado: fica um resumo que não se deixa ler, a primeira letra e o que vem depois do @.',
            '**IA, se a ligares.** O que lhe escreves, as fotografias, os ficheiros e os links que lhe mandas, e as categorias que escolheres. Passa pelo servidor da PACE, que não guarda nada disto, e vai para a Anthropic, a empresa que faz a IA. Em regra, [a Anthropic apaga-o ao fim de 30 dias](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), com exceções por segurança ou por lei.',
            '**Procurar alimentos.** A palavra ou o código de barras vai para o Open Food Facts através do servidor da PACE, sem dizer quem pergunta.',
            '**Avisos, se os ligares.** O endereço que o teu telemóvel dá para os receber, a hora, o fuso horário e se já fechaste o dia.',
            '**Equipa, se entrares numa.** A tua alcunha, os dias em que fizeste alguma coisa e os km de cada dia. Quem está na equipa vê isto.',
            '**Publicações na equipa, se as fizeres.** O título do treino, os números, os músculos, o desenho do percurso, o que escreveres e as fotografias e vídeos que juntares. O percurso vai sem mapa e sem coordenadas, e tu escolhes o que aparece. As fotografias e os vídeos vão sem o sítio onde foram tirados. Só quem está na equipa os vê.',
            '**Assinatura.** Um número ao acaso que identifica o telemóvel, o dia em que começou a experiência e o número da assinatura no Stripe. O cartão é escrito na página do Stripe, e a PACE nunca o vê.',
            '**Mensagens que nos mandas.** O que escreves, o teu email se o deixares, a versão da PACE, a língua, o ecrã, o tipo de telemóvel e, num problema, o que falhou. Se denunciares uma resposta da IA, vai essa resposta, sem a tua pergunta.',
            '**Música.** Ao abrires uma playlist, o leitor é do Spotify, do YouTube ou da app de onde ela vem, e valem as regras deles.',
          ]],
        },
        {
          title: 'Dados de saúde',
          body: [
            'O peso, a alimentação, o sono e o treino podem dizer coisas sobre a tua saúde. Só saem do telemóvel com a tua autorização, quando crias uma conta, ligas a IA ou publicas um treino, e podes voltar atrás quando quiseres.',
          ],
        },
        {
          title: 'Porque podemos usar estes dados',
          body: [
            'Usamos os dados da IA, da equipa, dos avisos e da recuperação por email porque o autorizaste. Usamos os da conta e da assinatura para te dar o que pediste. E usamos as contagens de uso para proteger o serviço de abusos.',
          ],
        },
        {
          title: 'Quanto tempo ficam',
          body: [[
            '**Conta e recuperação por email:** até as apagares.',
            '**Avisos:** até os desligares.',
            '**Equipa:** até saíres. Os teus km continuam no total da equipa, sem o teu nome.',
            '**Publicações na equipa:** 30 dias, ou até as apagares ou saíres da equipa. Uma cópia do servidor pode demorar mais uns minutos a desaparecer.',
            '**Mensagens:** 90 dias no servidor. Se também chegarem ao nosso email, até o assunto ficar resolvido.',
            '**Contagens de uso:** 40 dias, no máximo.',
            '**Número ao acaso do telemóvel e dia da experiência:** ficam, para a semana de experiência não recomeçar.',
            '**Faturas:** o tempo que a lei pedir, no Stripe.',
          ]],
        },
        {
          title: 'Quem trabalha connosco',
          body: [
            'Cloudflare (servidor), GitHub (páginas da PACE), Anthropic (IA), Open Food Facts (alimentos), Stripe (pagamentos), Brevo (emails) e os serviços de avisos da Apple, da Google, da Mozilla ou da Microsoft.',
            'Algumas são empresas dos Estados Unidos e podem tratar dados fora da União Europeia, com as garantias que a lei exige.',
            'Como em qualquer site, o servidor vê o endereço de rede (IP) de quem lhe fala. A PACE só o usa para travar abusos, e guarda dele um resumo que não se deixa ler, durante dois dias.',
          ],
        },
        {
          title: 'Os teus direitos',
          body: [
            'Podes ver, corrigir, levar contigo e apagar os teus dados, e retirar uma autorização que deste. Quase tudo se faz na aplicação: em Perfil exportas uma cópia de tudo, e na IA escolhes o que ela pode ler. Para o resto, escreve-nos: {contacto}.',
            'Também podes apresentar queixa à autoridade de proteção de dados do teu país. Em Portugal é a [CNPD](https://www.cnpd.pt).',
          ],
        },
        {
          title: 'Idade',
          body: ['Se tens menos de 16 anos, usa a PACE com a autorização de quem é responsável por ti.'],
        },
        {
          title: 'Se isto mudar',
          body: ['Mudamos a data no topo desta página. Se a mudança for importante, dizemos-to na aplicação.'],
        },
      ],
    },
    termos: {
      title: 'Termos de utilização',
      intro: 'O que podes esperar da PACE, e o que ela espera de ti. Ao usá-la, aceitas isto.',
      sections: [
        {
          title: 'O que é a PACE',
          body: [
            'Uma aplicação para organizares o treino, a alimentação, o sono e os hábitos.',
            'Quem a faz é {nome}.',
          ],
        },
        {
          title: 'Não substitui um médico',
          body: [
            'A PACE não dá conselhos médicos, não diagnostica e não trata. Os valores que mostra são estimativas.',
            'Antes de mudares o treino ou a alimentação, fala com um profissional de saúde se tiveres uma doença, uma lesão ou uma alergia, durante a gravidez, ou se já tiveste uma relação difícil com a comida.',
            'Interrompe o exercício se sentires dor, tonturas ou falta de ar. Numa emergência, liga para o número de emergência do teu país.',
          ],
        },
        {
          title: 'A IA pode enganar-se',
          body: [
            'As respostas são geradas por um computador. As calorias de uma fotografia, por exemplo, são um palpite. Confirma antes de seguires um plano, e lê sempre os rótulos se tiveres uma alergia.',
            'A IA só muda alguma coisa na aplicação depois de tu confirmares.',
          ],
        },
        {
          title: 'A tua conta',
          body: [
            'A conta abre-se com um código. Quem o tiver vê os teus dados: não o partilhes.',
            'Se o perderes e não tiveres ligado um email, ninguém consegue abrir a conta, nem quem faz a PACE.',
          ],
        },
        {
          title: 'Assinaturas',
          body: [
            'A versão normal é grátis. A premium e a Max pagam-se por mês, ao preço que a aplicação mostra, com IVA incluído.',
            'A assinatura renova-se todos os meses até a cancelares, em Perfil, Assinatura. Depois de cancelares, continuas a usá-la até ao fim do que já pagaste.',
            'O pagamento é feito na página do Stripe, que também trata da fatura.',
            'A semana de experiência não pede cartão. No fim, ficas com a versão normal e não pagas nada.',
            'Se vives na União Europeia, tens 14 dias para desistires da compra, como a lei prevê. Escreve-nos: {contacto}.',
            'Se o preço mudar, dizemos-te antes, e podes cancelar.',
          ],
        },
        {
          title: 'Usar com respeito',
          body: [
            'Não tentes entrar na conta de outra pessoa, não sobrecarregues o serviço, e não uses alcunhas que ofendam. Podemos fechar o acesso a quem o fizer.',
            'Publica só o que é teu, e só mostra outras pessoas se elas concordarem. Não é permitido publicar ódio, assédio, nudez, violência ou qualquer coisa ilegal. Cada publicação tem um botão para a denunciar: lemos as denúncias, e podemos apagar a publicação e fechar o acesso a quem a fez.',
          ],
        },
        {
          title: 'Se alguma coisa falhar',
          body: [
            'Fazemos por manter a PACE a funcionar, mas não prometemos que nunca falhe. Cria uma conta ou exporta uma cópia de vez em quando.',
            'Nada nestes termos te tira os direitos que a lei te dá.',
          ],
        },
        {
          title: 'Deixar de usar',
          body: ['Podes parar e apagar tudo quando quiseres. Se tiveres uma assinatura, cancela-a primeiro.'],
        },
        {
          title: 'Lei e contacto',
          body: [
            'Aplica-se a lei portuguesa, sem te tirar a proteção da lei do país onde vives.',
            'Para falares connosco: {contacto}.',
          ],
        },
      ],
    },
    apagar: {
      title: 'Apagar a conta e os dados',
      intro: 'Na PACE, apagas tudo sem pedires a ninguém. Se já não consegues entrar na aplicação, vê a última parte.',
      sections: [
        {
          title: 'Apagar a conta',
          body: [
            'Na PACE, vai a Perfil, Conta, Apagar a conta. A cópia que está no servidor desaparece, e a recuperação por email também. O que está no telemóvel fica.',
          ],
        },
        {
          title: 'Apagar o que está no telemóvel',
          body: ['Vai a Perfil, Dados, Repor aplicação. Apaga o perfil, as fotografias e todos os registos.'],
        },
        {
          title: 'Equipa e avisos',
          body: ['Sai da equipa em Perfil, Equipa, e desliga os avisos em Perfil, Notificações. O que o servidor guardava para isso é apagado nesse momento, com as tuas publicações.'],
        },
        {
          title: 'Assinatura',
          body: ['Apagar a conta não cancela a assinatura. Cancela-a primeiro, em Perfil, Assinatura.'],
        },
        {
          title: 'O que fica',
          body: ['As faturas, no Stripe, durante o tempo que a lei pede. E o número ao acaso do telemóvel com o dia em que começou a experiência, que não diz quem és.'],
        },
        {
          title: 'Já não consegues entrar?',
          body: ['Escreve-nos: {contacto}. Diz que queres apagar a conta PACE e, se tiveres ligado um email, escreve a partir dele.'],
        },
      ],
    },
  },
};

export default texts;
