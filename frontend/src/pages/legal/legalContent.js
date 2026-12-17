// Text of the Terms and Privacy pages, per language. Each document is a list of
// sections; a section body is a list of paragraphs and/or bullet lists.
// Keep both languages in step when editing.

export const LEGAL_UPDATED = "2026-12-16";

const CONTACT = "info@guardianspredict.com";

export const LEGAL_CONTENT = {
  es: {
    updatedLabel: "Última actualización",
    contactLabel: "Contacto",
    terms: {
      eyebrow: "Legal",
      title: "Términos y condiciones",
      intro:
        "Al usar Guardians Predictions aceptás estos términos. Si no estás de acuerdo, no uses el servicio.",
      sections: [
        {
          title: "1. Uso del servicio",
          body: [
            "Podés usar la plataforma para fines personales y de acuerdo con estos términos y la ley aplicable. No está permitido usarla de forma fraudulenta, abusiva o que afecte su funcionamiento.",
          ],
        },
        {
          title: "2. Cuenta",
          body: [
            "Sos responsable de la actividad de tu cuenta y de mantener tus credenciales en reserva. La información que cargues tiene que ser verdadera.",
          ],
        },
        {
          title: "3. Contenido",
          body: [
            "Sos responsable del contenido que publiques. Podemos quitar contenido o limitar cuentas que incumplan estos términos.",
          ],
        },
        {
          title: "4. Responsabilidad",
          body: [
            "El servicio se ofrece tal como está, sin garantías de disponibilidad continua ni de ausencia de errores.",
          ],
        },
        {
          title: "5. Cambios",
          body: [
            "Podemos modificar estos términos en cualquier momento. La versión vigente es la publicada en esta página.",
          ],
        },
        {
          title: "6. Contacto",
          body: [`Para consultas escribinos a ${CONTACT}.`],
        },
      ],
    },
    privacy: {
      eyebrow: "Legal",
      title: "Política de privacidad",
      intro:
        "Esta política explica qué datos personales trata Guardians Predictions, para qué los usa y qué podés hacer con ellos.",
      sections: [
        {
          title: "1. Datos que tratamos",
          body: [
            [
              "Cuenta: nombre de usuario, nombre visible, emoji de perfil, descripción y links que elijas mostrar.",
              "Email: si ingresás con Guardians ID, recibimos tu email para identificar tu cuenta.",
              "Actividad: operaciones, posiciones, saldo de GOBx, mercados creados, comentarios, likes y reportes.",
              "Datos técnicos: dirección IP, tipo de navegador y registros del servidor necesarios para operar y proteger el servicio.",
            ],
          ],
        },
        {
          title: "2. Para qué los usamos",
          body: [
            [
              "Crear y mantener tu cuenta.",
              "Registrar tus operaciones y calcular saldos, posiciones y rankings.",
              "Mostrar tu perfil público y tus comentarios.",
              "Moderar contenido, prevenir fraude y abuso, y proteger la seguridad de la plataforma.",
              "Responder tus consultas.",
            ],
            "No vendemos tus datos ni los usamos para publicidad.",
          ],
        },
        {
          title: "3. Qué es público",
          body: [
            "Tu nombre de usuario, nombre visible, emoji, descripción, links, comentarios y tu actividad en los mercados (operaciones, posiciones y lugar en los rankings) son visibles para otros usuarios. Tu email no se muestra.",
          ],
        },
        {
          title: "4. Con quién los compartimos",
          body: [
            [
              "Guardians ID, si lo usás para ingresar.",
              "Proveedores de infraestructura que nos ayudan a operar el servicio, como red y entrega de contenido, fuentes tipográficas e imágenes.",
              "Autoridades, cuando una ley u orden judicial lo exija.",
            ],
          ],
        },
        {
          title: "5. Almacenamiento en tu navegador",
          body: [
            "Usamos el almacenamiento local del navegador para mantener tu sesión iniciada, recordar tu idioma y reconocer tu dispositivo al ingresar con Guardians ID. No usamos cookies de publicidad ni herramientas de analítica de terceros.",
          ],
        },
        {
          title: "6. Conservación",
          body: [
            "Conservamos tus datos mientras tu cuenta esté activa. Si pedís cerrarla, eliminamos o anonimizamos tus datos personales. El registro de operaciones puede conservarse de forma anonimizada para mantener la integridad de los mercados y los saldos.",
          ],
        },
        {
          title: "7. Seguridad",
          body: [
            "Usamos conexiones cifradas y controles de acceso para proteger la información. Ningún sistema es infalible: si detectás un problema de seguridad, avisanos.",
          ],
        },
        {
          title: "8. Tus derechos",
          body: [
            `Podés pedir acceso, corrección o eliminación de tus datos personales escribiendo a ${CONTACT}. Respondemos según la normativa de protección de datos aplicable.`,
          ],
        },
        {
          title: "9. Cambios",
          body: [
            "Si actualizamos esta política lo vamos a indicar en esta página con una nueva fecha de actualización.",
          ],
        },
      ],
    },
  },
  en: {
    updatedLabel: "Last updated",
    contactLabel: "Contact",
    terms: {
      eyebrow: "Legal",
      title: "Terms and conditions",
      intro:
        "By using Guardians Predictions you accept these terms. If you do not agree, do not use the service.",
      sections: [
        {
          title: "1. Use of the service",
          body: [
            "You may use the platform for personal purposes and in accordance with these terms and applicable law. Using it fraudulently, abusively or in a way that affects its operation is not allowed.",
          ],
        },
        {
          title: "2. Account",
          body: [
            "You are responsible for the activity on your account and for keeping your credentials private. The information you provide must be accurate.",
          ],
        },
        {
          title: "3. Content",
          body: [
            "You are responsible for the content you post. We may remove content or limit accounts that break these terms.",
          ],
        },
        {
          title: "4. Liability",
          body: [
            "The service is provided as is, with no guarantee of continuous availability or freedom from errors.",
          ],
        },
        {
          title: "5. Changes",
          body: [
            "We may change these terms at any time. The current version is the one published on this page.",
          ],
        },
        {
          title: "6. Contact",
          body: [`For questions, write to ${CONTACT}.`],
        },
      ],
    },
    privacy: {
      eyebrow: "Legal",
      title: "Privacy policy",
      intro:
        "This policy explains which personal data Guardians Predictions handles, what it is used for and what you can do about it.",
      sections: [
        {
          title: "1. Data we handle",
          body: [
            [
              "Account: username, display name, profile emoji, description and the links you choose to show.",
              "Email: if you sign in with Guardians ID, we receive your email to identify your account.",
              "Activity: trades, positions, GOBx balance, markets created, comments, likes and reports.",
              "Technical data: IP address, browser type and the server logs needed to run and protect the service.",
            ],
          ],
        },
        {
          title: "2. What we use it for",
          body: [
            [
              "Creating and maintaining your account.",
              "Recording your trades and calculating balances, positions and rankings.",
              "Showing your public profile and your comments.",
              "Moderating content, preventing fraud and abuse, and keeping the platform secure.",
              "Answering your questions.",
            ],
            "We do not sell your data or use it for advertising.",
          ],
        },
        {
          title: "3. What is public",
          body: [
            "Your username, display name, emoji, description, links, comments and your market activity (trades, positions and ranking places) are visible to other users. Your email is not shown.",
          ],
        },
        {
          title: "4. Who we share it with",
          body: [
            [
              "Guardians ID, if you use it to sign in.",
              "Infrastructure providers that help us run the service, such as networking and content delivery, fonts and images.",
              "Authorities, when a law or court order requires it.",
            ],
          ],
        },
        {
          title: "5. Storage in your browser",
          body: [
            "We use your browser's local storage to keep you signed in, remember your language and recognise your device when you sign in with Guardians ID. We do not use advertising cookies or third-party analytics.",
          ],
        },
        {
          title: "6. Retention",
          body: [
            "We keep your data while your account is active. If you ask us to close it, we delete or anonymise your personal data. The trade record may be kept in anonymised form to preserve the integrity of markets and balances.",
          ],
        },
        {
          title: "7. Security",
          body: [
            "We use encrypted connections and access controls to protect information. No system is infallible: if you find a security problem, let us know.",
          ],
        },
        {
          title: "8. Your rights",
          body: [
            `You can request access to, correction of or deletion of your personal data by writing to ${CONTACT}. We respond according to the applicable data protection law.`,
          ],
        },
        {
          title: "9. Changes",
          body: [
            "If we update this policy we will show it on this page with a new update date.",
          ],
        },
      ],
    },
  },
};
