import type { LegalTexts } from './index';

const texts: LegalTexts = {
  updated: 'Mis à jour le {0}',
  help: 'page d’aide de PACE',
  docs: {
    privacidade: {
      title: 'Confidentialité',
      intro: 'PACE garde ta journée sur ton téléphone. Voici ce qui en sort, où ça va, et comment tu l’effaces.',
      sections: [
        {
          title: 'Qui est responsable',
          body: [
            'PACE est faite par {nome}, qui répond de tes données.',
            'Pour toute question sur tes données, écris-nous : {contacto}.',
          ],
        },
        {
          title: 'Ce qui reste sur ton téléphone',
          body: [
            'Le profil, les entraînements, les parcours, les repas, le sommeil, les habitudes, les mesures, les photos et les conversations avec l’IA sont gardés sur le téléphone. Sans compte, sans IA, sans équipe et sans notifications, rien de tout ça n’en sort.',
            'Le GPS ne sert que quand tu prépares ou fais une activité.',
            'PACE n’a pas de publicité, ne vend pas de données et n’utilise pas d’outils qui suivent ce que tu fais.',
          ],
        },
        {
          title: 'Ce qui sort du téléphone, et quand',
          body: [[
            '**Compte, si tu en crées un.** Une copie de ce que tu enregistres, sauf les photos du corps. Elle est chiffrée sur le téléphone avec le code de ton compte, et PACE ne peut pas la lire.',
            '**Récupération par e-mail, si tu l’actives.** Une copie chiffrée du code de ton compte, pour pouvoir te le rendre. Ton e-mail n’est pas gardé : il reste une empreinte illisible, la première lettre et ce qui suit le @.',
            '**IA, si tu l’actives.** Ce que tu lui écris, les photos, les fichiers et les liens que tu lui envoies, et les catégories que tu choisis. Ça passe par le serveur de PACE, qui n’en garde rien, et ça va chez Anthropic, l’entreprise qui fait l’IA. En règle générale, [Anthropic l’efface au bout de 30 jours](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), avec des exceptions pour la sécurité ou la loi.',
            '**Recherche d’aliments.** Le mot ou le code-barres va chez Open Food Facts par le serveur de PACE, sans dire qui demande.',
            '**Notifications, si tu les actives.** L’adresse que ton téléphone donne pour les recevoir, l’heure, le fuseau horaire et si ta journée est bouclée.',
            '**Équipe, si tu en rejoins une.** Ton surnom, les jours où tu as fait quelque chose et les km de chaque jour. Toute l’équipe voit ça.',
            '**Publications dans l’équipe, si tu en fais.** Le titre de l’entraînement, les chiffres, les muscles, le tracé du parcours, ce que tu écris et les photos et vidéos que tu ajoutes. Le parcours part sans carte ni coordonnées, et tu choisis ce qui s’affiche. Les photos et les vidéos partent sans le lieu où elles ont été prises. Seule l’équipe les voit.',
            '**Abonnement.** Un numéro au hasard qui identifie le téléphone, le jour où l’essai a commencé et le numéro de l’abonnement chez Stripe. La carte se saisit sur la page de Stripe, et PACE ne la voit jamais.',
            '**Messages que tu nous envoies.** Ce que tu écris, ton e-mail si tu le laisses, la version de PACE, la langue, l’écran, le type de téléphone et, en cas de problème, ce qui a échoué. Si tu signales une réponse de l’IA, cette réponse part aussi, sans ta question.',
            '**Musique.** Quand tu ouvres une playlist, le lecteur est celui de Spotify, de YouTube ou de l’app d’où elle vient, et ce sont leurs règles qui valent.',
          ]],
        },
        {
          title: 'Données de santé',
          body: [
            'Le poids, l’alimentation, le sommeil et l’entraînement peuvent dire des choses sur ta santé. Ils ne sortent du téléphone qu’avec ton accord, quand tu crées un compte, que tu actives l’IA ou que tu publies un entraînement, et tu peux revenir en arrière quand tu veux.',
          ],
        },
        {
          title: 'Pourquoi nous pouvons utiliser ces données',
          body: [
            'Nous utilisons les données de l’IA, de l’équipe, des notifications et de la récupération par e-mail parce que tu l’as autorisé. Celles du compte et de l’abonnement, pour te donner ce que tu as demandé. Et les compteurs d’utilisation, pour protéger le service des abus.',
          ],
        },
        {
          title: 'Combien de temps elles restent',
          body: [[
            '**Compte et récupération par e-mail :** jusqu’à ce que tu les supprimes.',
            '**Notifications :** jusqu’à ce que tu les désactives.',
            '**Équipe :** jusqu’à ce que tu la quittes. Tes km restent dans le total de l’équipe, sans ton nom.',
            '**Publications dans l’équipe :** 30 jours, ou jusqu’à ce que tu les effaces ou que tu quittes l’équipe. Une copie sur le serveur peut mettre quelques minutes de plus à disparaître.',
            '**Messages :** 90 jours sur le serveur. S’ils arrivent aussi dans notre boîte mail, jusqu’à ce que la question soit réglée.',
            '**Compteurs d’utilisation :** 40 jours au plus.',
            '**Numéro au hasard du téléphone et jour de l’essai :** ils restent, pour que la semaine d’essai ne recommence pas.',
            '**Factures :** le temps que la loi demande, chez Stripe.',
          ]],
        },
        {
          title: 'Qui travaille avec nous',
          body: [
            'Cloudflare (serveur), GitHub (pages de PACE), Anthropic (IA), Open Food Facts (aliments), Stripe (paiements), Brevo (e-mails) et les services de notifications d’Apple, de Google, de Mozilla ou de Microsoft.',
            'Certaines sont des entreprises des États-Unis et peuvent traiter des données hors de l’Union européenne, avec les garanties que la loi exige.',
            'Comme sur tout site, le serveur voit l’adresse réseau (IP) de qui lui parle. PACE ne s’en sert que pour freiner les abus, et en garde une empreinte illisible pendant deux jours.',
          ],
        },
        {
          title: 'Tes droits',
          body: [
            'Tu peux voir, corriger, emporter et effacer tes données, et retirer un accord que tu as donné. Presque tout se fait dans l’application : dans Profil tu exportes une copie de tout, et dans l’IA tu choisis ce qu’elle peut lire. Pour le reste, écris-nous : {contacto}.',
            'Tu peux aussi porter plainte auprès de l’autorité de protection des données de ton pays. En France c’est la [CNIL](https://www.cnil.fr) et au Portugal la [CNPD](https://www.cnpd.pt).',
          ],
        },
        {
          title: 'Âge',
          body: ['Si tu as moins de 16 ans, utilise PACE avec l’accord de la personne responsable de toi.'],
        },
        {
          title: 'Si ça change',
          body: ['Nous changeons la date en haut de cette page. Si le changement est important, nous te le disons dans l’application.'],
        },
      ],
    },
    termos: {
      title: 'Conditions d’utilisation',
      intro: 'Ce que tu peux attendre de PACE, et ce qu’elle attend de toi. En l’utilisant, tu acceptes ceci.',
      sections: [
        {
          title: 'Ce qu’est PACE',
          body: [
            'Une application pour organiser l’entraînement, l’alimentation, le sommeil et les habitudes.',
            'Elle est faite par {nome}.',
          ],
        },
        {
          title: 'Elle ne remplace pas un médecin',
          body: [
            'PACE ne donne pas de conseils médicaux, ne pose pas de diagnostic et ne soigne pas. Les valeurs affichées sont des estimations.',
            'Avant de changer ton entraînement ou ton alimentation, parle à un professionnel de santé en cas de maladie, de blessure ou d’allergie, pendant une grossesse, ou si ton rapport à la nourriture a déjà été difficile.',
            'Arrête en cas de douleur, de vertige ou d’essoufflement anormal. En cas d’urgence, appelle le numéro d’urgence de ton pays.',
          ],
        },
        {
          title: 'L’IA peut se tromper',
          body: [
            'Ses réponses sont générées par un ordinateur. Les calories d’une photo, par exemple, sont une supposition. Vérifie avant de suivre un plan, et lis toujours les étiquettes en cas d’allergie.',
            'L’IA ne change quelque chose dans l’application qu’après ta confirmation.',
          ],
        },
        {
          title: 'Ton compte',
          body: [
            'Le compte s’ouvre avec un code. La personne qui l’a voit tes données : ne le partage pas.',
            'Si tu le perds sans avoir lié d’e-mail, personne ne peut ouvrir le compte, pas même les personnes qui font PACE.',
          ],
        },
        {
          title: 'Abonnements',
          body: [
            'La version normale est gratuite. La premium et la Max se paient au mois, au prix affiché dans l’application, TVA comprise.',
            'L’abonnement se renouvelle chaque mois jusqu’à ce que tu l’annules, dans Profil, Abonnement. Après, tu le gardes jusqu’à la fin de ce que tu as déjà payé.',
            'Le paiement se fait sur la page de Stripe, qui s’occupe aussi de la facture.',
            'La semaine d’essai ne demande pas de carte. À la fin, tu gardes la version normale et tu ne paies rien.',
            'Si tu vis dans l’Union européenne, tu as 14 jours pour renoncer à l’achat, comme la loi le prévoit. Écris-nous : {contacto}.',
            'Si le prix change, nous te le disons avant, et tu peux annuler.',
          ],
        },
        {
          title: 'Du respect',
          body: [
            'N’essaie pas d’entrer dans le compte de quelqu’un d’autre, ne surcharge pas le service et n’utilise pas de surnoms blessants. Nous pouvons fermer l’accès en cas d’abus.',
            'Publie seulement ce qui t’appartient, et ne montre d’autres personnes qu’avec leur accord. La haine, le harcèlement, la nudité, la violence et tout contenu illégal sont interdits. Chaque publication a un bouton pour la signaler : nous lisons les signalements, et nous pouvons effacer la publication et fermer l’accès à la personne qui l’a faite.',
          ],
        },
        {
          title: 'Si quelque chose tombe en panne',
          body: [
            'Nous faisons de notre mieux pour que PACE fonctionne, mais nous ne promettons pas qu’elle ne tombe jamais en panne. Crée un compte ou exporte une copie de temps en temps.',
            'Rien dans ces conditions ne t’enlève les droits que la loi te donne.',
          ],
        },
        {
          title: 'Arrêter',
          body: ['Tu peux arrêter et tout effacer quand tu veux. Si tu as un abonnement, annule-le d’abord.'],
        },
        {
          title: 'Loi et contact',
          body: [
            'La loi portugaise s’applique, sans t’enlever la protection de la loi du pays où tu vis.',
            'Pour nous parler : {contacto}.',
          ],
        },
      ],
    },
    apagar: {
      title: 'Supprimer le compte et les données',
      intro: 'Dans PACE, tu effaces tout sans rien demander à personne. Si tu n’arrives plus à entrer dans l’application, regarde la dernière partie.',
      sections: [
        {
          title: 'Supprimer le compte',
          body: [
            'Dans PACE, va dans Profil, Compte, Supprimer le compte. La copie qui est sur le serveur disparaît, et la récupération par e-mail aussi. Ce qui est sur le téléphone reste.',
          ],
        },
        {
          title: 'Effacer ce qui est sur le téléphone',
          body: ['Va dans Profil, Données, Réinitialiser l’application. Le profil, les photos et tout ce que tu as enregistré s’effacent.'],
        },
        {
          title: 'Équipe et notifications',
          body: ['Quitte l’équipe dans Profil, Équipe, et désactive les notifications dans Profil, Notifications. Ce que le serveur gardait pour ça est effacé à ce moment-là, avec tes publications.'],
        },
        {
          title: 'Abonnement',
          body: ['Supprimer le compte n’annule pas l’abonnement. Annule-le d’abord, dans Profil, Abonnement.'],
        },
        {
          title: 'Ce qui reste',
          body: ['Les factures, chez Stripe, le temps que la loi demande. Et le numéro au hasard du téléphone avec le jour où l’essai a commencé, qui ne dit pas qui tu es.'],
        },
        {
          title: 'Tu n’arrives plus à entrer ?',
          body: ['Écris-nous : {contacto}. Dis que tu veux supprimer ton compte PACE et, si tu avais lié un e-mail, écris depuis cette adresse.'],
        },
      ],
    },
  },
};

export default texts;
