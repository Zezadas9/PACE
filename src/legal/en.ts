import type { LegalTexts } from './index';

const texts: LegalTexts = {
  updated: 'Updated on {0}',
  help: 'PACE help page',
  docs: {
    privacidade: {
      title: 'Privacy',
      intro: 'PACE keeps your day on your phone. Here’s what leaves it, where it goes, and how you delete it.',
      sections: [
        {
          title: 'Who is responsible',
          body: [
            'PACE is made by {nome}, who is responsible for your data.',
            'For anything about your data, write to us: {contacto}.',
          ],
        },
        {
          title: 'What stays on your phone',
          body: [
            'Your profile, workouts, routes, meals, sleep, habits, measurements, photos and AI chats are kept on your phone. If you don’t use an account, the AI, a team or notifications, none of it leaves.',
            'GPS is only used when you prepare or do an activity.',
            'PACE has no ads, doesn’t sell data and doesn’t use tools that track what you do.',
          ],
        },
        {
          title: 'What leaves your phone, and when',
          body: [[
            '**Account, if you create one.** A copy of what you log, except your body photos. It’s encrypted on your phone with your account code, and PACE can’t read it.',
            '**Email recovery, if you turn it on.** An encrypted copy of your account code, so we can give it back to you. Your email isn’t stored: we keep a digest that can’t be read back, its first letter and whatever comes after the @.',
            '**AI, if you turn it on.** What you write to it, the photos, files and links you send, and the categories you choose. It goes through the PACE server, which keeps none of it, to Anthropic, the company that makes the AI. As a rule, [Anthropic deletes it within 30 days](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), with exceptions for safety or legal reasons.',
            '**Food search.** The word or barcode goes to Open Food Facts through the PACE server, without saying who is asking.',
            '**Notifications, if you turn them on.** The address your phone gives for receiving them, the time, the time zone and whether you’ve closed your day.',
            '**Team, if you join one.** Your nickname, the days you did something and the km for each day. Everyone in the team can see this.',
            '**Team posts, if you make any.** The workout title, the numbers, the muscles, the outline of your route, what you write and the photos and videos you add. The route goes without a map or coordinates, and you choose what shows. Photos and videos go without the place where they were taken. Only people in the team can see them.',
            '**Subscription.** A random number that identifies the phone, the day your trial started and your subscription number at Stripe. You enter your card on Stripe’s page, and PACE never sees it.',
            '**Messages you send us.** What you write, your email if you leave it, the PACE version, the language, the screen, the type of phone and, for a problem, what failed. If you report an AI answer, that answer goes too, without your question.',
            '**Music.** When you open a playlist, the player belongs to Spotify, YouTube or the app it comes from, and their rules apply.',
          ]],
        },
        {
          title: 'Health data',
          body: [
            'Your weight, food, sleep and training can say things about your health. They only leave your phone with your permission, when you create an account, turn on the AI or post a workout, and you can change your mind whenever you like.',
          ],
        },
        {
          title: 'Why we can use this data',
          body: [
            'We use AI, team, notification and email recovery data because you allowed it. We use account and subscription data to give you what you asked for. And we use usage counts to protect the service from abuse.',
          ],
        },
        {
          title: 'How long it’s kept',
          body: [[
            '**Account and email recovery:** until you delete them.',
            '**Notifications:** until you turn them off.',
            '**Team:** until you leave. Your km stay in the team total, without your name.',
            '**Team posts:** 30 days, or until you delete them or leave the team. A copy on the server may take a few more minutes to disappear.',
            '**Messages:** 90 days on the server. If they also reach our email, until the matter is settled.',
            '**Usage counts:** 40 days at most.',
            '**The phone’s random number and trial date:** kept, so the trial week can’t restart.',
            '**Invoices:** as long as the law requires, at Stripe.',
          ]],
        },
        {
          title: 'Who works with us',
          body: [
            'Cloudflare (server), GitHub (PACE pages), Anthropic (AI), Open Food Facts (foods), Stripe (payments), Brevo (emails) and the notification services of Apple, Google, Mozilla or Microsoft.',
            'Some are US companies and may process data outside the European Union, with the safeguards the law requires.',
            'As with any website, the server sees the network address (IP) of whoever talks to it. PACE only uses it to stop abuse, and keeps a digest of it that can’t be read back, for two days.',
          ],
        },
        {
          title: 'Your rights',
          body: [
            'You can see, correct, take with you and delete your data, and withdraw a permission you gave. You can do almost all of it in the app: in Profile you export a copy of everything, and in the AI you choose what it can read. For the rest, write to us: {contacto}.',
            'You can also complain to your country’s data protection authority. In Portugal it’s the [CNPD](https://www.cnpd.pt).',
          ],
        },
        {
          title: 'Age',
          body: ['If you’re under 16, use PACE with the permission of whoever is responsible for you.'],
        },
        {
          title: 'If this changes',
          body: ['We change the date at the top of this page. If the change matters, we’ll tell you in the app.'],
        },
      ],
    },
    termos: {
      title: 'Terms of use',
      intro: 'What you can expect from PACE, and what it expects from you. By using it, you accept this.',
      sections: [
        {
          title: 'What PACE is',
          body: [
            'An app to organise your training, food, sleep and habits.',
            'It’s made by {nome}.',
          ],
        },
        {
          title: 'It doesn’t replace a doctor',
          body: [
            'PACE doesn’t give medical advice, diagnose or treat. The values it shows are estimates.',
            'Before you change your training or your food, talk to a health professional if you have an illness, an injury or an allergy, during pregnancy, or if you’ve had a difficult relationship with food.',
            'Stop if you feel pain, dizziness or shortness of breath. In an emergency, call your country’s emergency number.',
          ],
        },
        {
          title: 'The AI can get things wrong',
          body: [
            'Its answers are generated by a computer. The calories in a photo, for example, are a guess. Check before following a plan, and always read labels if you have an allergy.',
            'The AI only changes something in the app after you confirm.',
          ],
        },
        {
          title: 'Your account',
          body: [
            'The account opens with a code. Anyone who has it can see your data: don’t share it.',
            'If you lose it and haven’t linked an email, nobody can open the account, not even whoever makes PACE.',
          ],
        },
        {
          title: 'Subscriptions',
          body: [
            'The standard version is free. Premium and Max are paid monthly, at the price shown in the app, VAT included.',
            'The subscription renews every month until you cancel it, in Profile, Subscription. After you cancel, you keep it until the end of what you’ve already paid for.',
            'You pay on Stripe’s page, and Stripe also handles the invoice.',
            'The trial week doesn’t ask for a card. When it ends, you’re on the standard version and pay nothing.',
            'If you live in the European Union, you have 14 days to withdraw from the purchase, as the law provides. Write to us: {contacto}.',
            'If the price changes, we’ll tell you first, and you can cancel.',
          ],
        },
        {
          title: 'Be respectful',
          body: [
            'Don’t try to get into someone else’s account, don’t overload the service, and don’t use offensive nicknames. We may close access to anyone who does.',
            'Only post what is yours, and only show other people if they agree. Hate, harassment, nudity, violence and anything illegal are not allowed. Every post has a button to report it: we read the reports, and we may delete the post and close access to whoever made it.',
          ],
        },
        {
          title: 'If something fails',
          body: [
            'We do our best to keep PACE working, but we can’t promise it will never fail. Create an account or export a copy now and then.',
            'Nothing in these terms takes away the rights the law gives you.',
          ],
        },
        {
          title: 'Leaving',
          body: ['You can stop and delete everything whenever you like. If you have a subscription, cancel it first.'],
        },
        {
          title: 'Law and contact',
          body: [
            'Portuguese law applies, without taking away the protection of the law where you live.',
            'To reach us: {contacto}.',
          ],
        },
      ],
    },
    apagar: {
      title: 'Delete your account and data',
      intro: 'In PACE, you delete everything without asking anyone. If you can’t get into the app any more, see the last part.',
      sections: [
        {
          title: 'Delete your account',
          body: [
            'In PACE, go to Profile, Account, Delete the account. The copy on the server disappears, and so does email recovery. What’s on your phone stays.',
          ],
        },
        {
          title: 'Delete what’s on your phone',
          body: ['Go to Profile, Data, Reset app. It deletes your profile, photos and everything you’ve logged.'],
        },
        {
          title: 'Team and notifications',
          body: ['Leave the team in Profile, Team, and turn off notifications in Profile, Notifications. What the server kept for them is deleted right then, along with your posts.'],
        },
        {
          title: 'Subscription',
          body: ['Deleting your account doesn’t cancel your subscription. Cancel it first, in Profile, Subscription.'],
        },
        {
          title: 'What stays',
          body: ['Invoices, at Stripe, for as long as the law requires. And the phone’s random number with the day the trial started, which doesn’t say who you are.'],
        },
        {
          title: 'Can’t get in any more?',
          body: ['Write to us: {contacto}. Say you want to delete your PACE account and, if you linked an email, write from that one.'],
        },
      ],
    },
  },
};

export default texts;
