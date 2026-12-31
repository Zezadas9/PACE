import type { LegalTexts } from './index';

const texts: LegalTexts = {
  updated: 'Actualizado el {0}',
  help: 'página de ayuda de PACE',
  docs: {
    privacidade: {
      title: 'Privacidad',
      intro: 'PACE guarda tu día en tu móvil. Aquí está lo que sale de él, adónde va y cómo lo borras.',
      sections: [
        {
          title: 'Quién es responsable',
          body: [
            'Quien hace PACE y responde por tus datos es {nome}.',
            'Para cualquier asunto sobre tus datos, escríbenos: {contacto}.',
          ],
        },
        {
          title: 'Lo que se queda en tu móvil',
          body: [
            'El perfil, los entrenos, los recorridos, las comidas, el sueño, los hábitos, las medidas, las fotos y las conversaciones con la IA se guardan en el móvil. Si no usas cuenta, IA, equipo ni avisos, nada de esto sale de ahí.',
            'El GPS solo se usa cuando preparas o haces una actividad.',
            'PACE no tiene anuncios, no vende datos y no usa herramientas que sigan lo que haces.',
          ],
        },
        {
          title: 'Lo que sale del móvil, y cuándo',
          body: [[
            '**Cuenta, si creas una.** Una copia de lo que registras, menos las fotos del cuerpo. Se cifra en el móvil con el código de tu cuenta, y PACE no puede leerla.',
            '**Recuperación por correo, si la activas.** Una copia cifrada del código de tu cuenta, para poder devolvértelo. Tu correo no se guarda: queda un resumen que no se puede leer, la primera letra y lo que va después de la @.',
            '**IA, si la activas.** Lo que le escribes, las fotos, los archivos y los enlaces que le mandas, y las categorías que elijas. Pasa por el servidor de PACE, que no guarda nada de esto, y va a Anthropic, la empresa que hace la IA. Por norma, [Anthropic lo borra a los 30 días](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), con excepciones por seguridad o por ley.',
            '**Buscar alimentos.** La palabra o el código de barras va a Open Food Facts a través del servidor de PACE, sin decir quién pregunta.',
            '**Avisos, si los activas.** La dirección que da tu móvil para recibirlos, la hora, la zona horaria y si ya has cerrado el día.',
            '**Equipo, si entras en uno.** Tu apodo, los días en que hiciste algo y los km de cada día. Quien está en el equipo ve esto.',
            '**Publicaciones en el equipo, si las haces.** El título del entreno, los números, los músculos, el dibujo del recorrido, lo que escribas y las fotos y vídeos que añadas. El recorrido va sin mapa y sin coordenadas, y tú eliges lo que aparece. Las fotos y los vídeos van sin el lugar donde se hicieron. Solo los ve quien está en el equipo.',
            '**Suscripción.** Un número al azar que identifica el móvil, el día en que empezó la prueba y el número de la suscripción en Stripe. La tarjeta se escribe en la página de Stripe, y PACE nunca la ve.',
            '**Mensajes que nos mandas.** Lo que escribes, tu correo si lo dejas, la versión de PACE, el idioma, la pantalla, el tipo de móvil y, si es un problema, lo que falló. Si denuncias una respuesta de la IA, va esa respuesta, sin tu pregunta.',
            '**Música.** Al abrir una playlist, el reproductor es de Spotify, de YouTube o de la app de donde viene, y valen sus reglas.',
          ]],
        },
        {
          title: 'Datos de salud',
          body: [
            'El peso, la alimentación, el sueño y el entreno pueden decir cosas sobre tu salud. Solo salen del móvil con tu autorización, cuando creas una cuenta, activas la IA o publicas un entreno, y puedes echarte atrás cuando quieras.',
          ],
        },
        {
          title: 'Por qué podemos usar estos datos',
          body: [
            'Usamos los datos de la IA, del equipo, de los avisos y de la recuperación por correo porque lo has autorizado. Usamos los de la cuenta y la suscripción para darte lo que has pedido. Y usamos los recuentos de uso para proteger el servicio de abusos.',
          ],
        },
        {
          title: 'Cuánto tiempo se guardan',
          body: [[
            '**Cuenta y recuperación por correo:** hasta que las borres.',
            '**Avisos:** hasta que los desactives.',
            '**Equipo:** hasta que salgas. Tus km siguen en el total del equipo, sin tu nombre.',
            '**Publicaciones en el equipo:** 30 días, o hasta que las borres o salgas del equipo. Una copia del servidor puede tardar unos minutos más en desaparecer.',
            '**Mensajes:** 90 días en el servidor. Si también llegan a nuestro correo, hasta resolver el asunto.',
            '**Recuentos de uso:** 40 días, como máximo.',
            '**Número al azar del móvil y día de la prueba:** se quedan, para que la semana de prueba no vuelva a empezar.',
            '**Facturas:** el tiempo que pida la ley, en Stripe.',
          ]],
        },
        {
          title: 'Quién trabaja con nosotros',
          body: [
            'Cloudflare (servidor), GitHub (páginas de PACE), Anthropic (IA), Open Food Facts (alimentos), Stripe (pagos), Brevo (correos) y los servicios de avisos de Apple, Google, Mozilla o Microsoft.',
            'Algunas son empresas de Estados Unidos y pueden tratar datos fuera de la Unión Europea, con las garantías que exige la ley.',
            'Como en cualquier web, el servidor ve la dirección de red (IP) de quien le habla. PACE solo la usa para frenar abusos, y guarda de ella un resumen que no se puede leer, durante dos días.',
          ],
        },
        {
          title: 'Tus derechos',
          body: [
            'Puedes ver, corregir, llevarte y borrar tus datos, y retirar una autorización que diste. Casi todo se hace en la aplicación: en Perfil exportas una copia de todo, y en la IA eliges lo que puede leer. Para lo demás, escríbenos: {contacto}.',
            'También puedes presentar una reclamación ante la autoridad de protección de datos de tu país. En España es la [AEPD](https://www.aepd.es) y en Portugal la [CNPD](https://www.cnpd.pt).',
          ],
        },
        {
          title: 'Edad',
          body: ['Si tienes menos de 16 años, usa PACE con la autorización de quien es responsable de ti.'],
        },
        {
          title: 'Si esto cambia',
          body: ['Cambiamos la fecha al principio de esta página. Si el cambio es importante, te lo decimos en la aplicación.'],
        },
      ],
    },
    termos: {
      title: 'Términos de uso',
      intro: 'Lo que puedes esperar de PACE, y lo que espera de ti. Al usarla, aceptas esto.',
      sections: [
        {
          title: 'Qué es PACE',
          body: [
            'Una aplicación para organizar el entreno, la alimentación, el sueño y los hábitos.',
            'Quien la hace es {nome}.',
          ],
        },
        {
          title: 'No sustituye a un médico',
          body: [
            'PACE no da consejos médicos, no diagnostica y no trata. Los valores que muestra son estimaciones.',
            'Antes de cambiar el entreno o la alimentación, habla con un profesional de la salud si tienes una enfermedad, una lesión o una alergia, durante el embarazo, o si has tenido una relación difícil con la comida.',
            'Para si sientes dolor, mareos o falta de aire. En una emergencia, llama al número de emergencias de tu país.',
          ],
        },
        {
          title: 'La IA puede equivocarse',
          body: [
            'Las respuestas las genera un ordenador. Las calorías de una foto, por ejemplo, son una suposición. Confirma antes de seguir un plan, y lee siempre las etiquetas si tienes una alergia.',
            'La IA solo cambia algo en la aplicación después de que lo confirmes.',
          ],
        },
        {
          title: 'Tu cuenta',
          body: [
            'La cuenta se abre con un código. Quien lo tenga ve tus datos: no lo compartas.',
            'Si lo pierdes y no has vinculado un correo, nadie puede abrir la cuenta, ni quien hace PACE.',
          ],
        },
        {
          title: 'Suscripciones',
          body: [
            'La versión normal es gratis. La premium y la Max se pagan por mes, al precio que muestra la aplicación, con IVA incluido.',
            'La suscripción se renueva cada mes hasta que la canceles, en Perfil, Suscripción. Después de cancelar, la sigues usando hasta el final de lo que ya has pagado.',
            'El pago se hace en la página de Stripe, que también se encarga de la factura.',
            'La semana de prueba no pide tarjeta. Al final te quedas con la versión normal y no pagas nada.',
            'Si vives en la Unión Europea, tienes 14 días para desistir de la compra, como prevé la ley. Escríbenos: {contacto}.',
            'Si el precio cambia, te lo decimos antes, y puedes cancelar.',
          ],
        },
        {
          title: 'Usarla con respeto',
          body: [
            'No intentes entrar en la cuenta de otra persona, no sobrecargues el servicio y no uses apodos que ofendan. Podemos cerrar el acceso a quien lo haga.',
            'Publica solo lo que es tuyo, y muestra a otras personas solo si están de acuerdo. No se permite publicar odio, acoso, desnudos, violencia ni nada ilegal. Cada publicación tiene un botón para denunciarla: leemos las denuncias, y podemos borrar la publicación y cerrar el acceso a quien la hizo.',
          ],
        },
        {
          title: 'Si algo falla',
          body: [
            'Hacemos lo posible para que PACE funcione, pero no prometemos que nunca falle. Crea una cuenta o exporta una copia de vez en cuando.',
            'Nada en estos términos te quita los derechos que te da la ley.',
          ],
        },
        {
          title: 'Dejar de usarla',
          body: ['Puedes parar y borrarlo todo cuando quieras. Si tienes una suscripción, cancélala primero.'],
        },
        {
          title: 'Ley y contacto',
          body: [
            'Se aplica la ley portuguesa, sin quitarte la protección de la ley del país donde vives.',
            'Para hablar con nosotros: {contacto}.',
          ],
        },
      ],
    },
    apagar: {
      title: 'Borrar la cuenta y los datos',
      intro: 'En PACE lo borras todo sin pedírselo a nadie. Si ya no puedes entrar en la aplicación, mira la última parte.',
      sections: [
        {
          title: 'Borrar la cuenta',
          body: [
            'En PACE, ve a Perfil, Cuenta, Borrar la cuenta. La copia que está en el servidor desaparece, y la recuperación por correo también. Lo que está en el móvil se queda.',
          ],
        },
        {
          title: 'Borrar lo que está en el móvil',
          body: ['Ve a Perfil, Datos, Restablecer aplicación. Borra el perfil, las fotos y todos los registros.'],
        },
        {
          title: 'Equipo y avisos',
          body: ['Sal del equipo en Perfil, Equipo, y desactiva los avisos en Perfil, Notificaciones. Lo que el servidor guardaba para eso se borra en ese momento, junto con tus publicaciones.'],
        },
        {
          title: 'Suscripción',
          body: ['Borrar la cuenta no cancela la suscripción. Cancélala primero, en Perfil, Suscripción.'],
        },
        {
          title: 'Lo que se queda',
          body: ['Las facturas, en Stripe, durante el tiempo que pide la ley. Y el número al azar del móvil con el día en que empezó la prueba, que no dice quién eres.'],
        },
        {
          title: '¿Ya no puedes entrar?',
          body: ['Escríbenos: {contacto}. Di que quieres borrar la cuenta de PACE y, si vinculaste un correo, escribe desde él.'],
        },
      ],
    },
  },
};

export default texts;
