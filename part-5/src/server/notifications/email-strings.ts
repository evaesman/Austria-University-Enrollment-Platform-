export type EmailLocale = "ru" | "uk" | "en" | "de";

type Strings = {
  footer: string;
  magicSubject: string; magicHeading: string; magicBody: string; magicCta: string;
  resetSubject: string; resetHeading: string; resetBody: string; resetCta: string;
  verifySubject: string; verifyHeading: string; verifyBody: string; verifyCta: string;
  inviteSubject: string; inviteHeading: string; inviteBody: string; inviteCta: string;
  genericCta: string;
};

export const emailStrings: Record<EmailLocale, Strings> = {
  en: {
    footer: "We provide guidance and document preparation. We are not lawyers and do not provide legal advice or represent you before authorities. You submit all applications yourself.",
    magicSubject: "Your sign-in link", magicHeading: "Sign in to Study Austria", magicBody: "Click the button below to sign in. The link is valid for 30 minutes. If you didn't ask for it, you can ignore this email.", magicCta: "Sign in",
    resetSubject: "Reset your password", resetHeading: "Reset your password", resetBody: "Click the button below to choose a new password. The link is valid for 1 hour.", resetCta: "Choose a new password",
    verifySubject: "Confirm your email", verifyHeading: "Confirm your email address", verifyBody: "Please confirm your email address so we can send you important updates about your case.", verifyCta: "Confirm email",
    inviteSubject: "You have a staff account", inviteHeading: "Welcome to the team", inviteBody: "An admin created a staff account for you. Choose a password to sign in. The link is valid for 7 days.", inviteCta: "Choose a password",
    genericCta: "Open your account",
  },
  ru: {
    footer: "Мы помогаем разобраться в правилах и подготовить документы. Мы не юристы, не даём юридических консультаций и не представляем вас перед ведомствами. Все заявления вы подаёте сами.",
    magicSubject: "Ссылка для входа", magicHeading: "Вход в Study Austria", magicBody: "Нажмите кнопку ниже, чтобы войти. Ссылка действует 30 минут. Если вы её не запрашивали, просто проигнорируйте это письмо.", magicCta: "Войти",
    resetSubject: "Сброс пароля", resetHeading: "Сброс пароля", resetBody: "Нажмите кнопку ниже, чтобы задать новый пароль. Ссылка действует 1 час.", resetCta: "Задать новый пароль",
    verifySubject: "Подтвердите e-mail", verifyHeading: "Подтвердите адрес e-mail", verifyBody: "Подтвердите адрес, чтобы мы могли присылать важные новости по вашему делу.", verifyCta: "Подтвердить",
    inviteSubject: "Для вас создан служебный аккаунт", inviteHeading: "Добро пожаловать в команду", inviteBody: "Администратор создал для вас служебный аккаунт. Задайте пароль, чтобы войти. Ссылка действует 7 дней.", inviteCta: "Задать пароль",
    genericCta: "Открыть личный кабинет",
  },
  uk: {
    footer: "Ми допомагаємо розібратися в правилах і підготувати документи. Ми не юристи, не надаємо юридичних консультацій і не представляємо вас перед органами влади. Усі заяви ви подаєте самостійно.",
    magicSubject: "Посилання для входу", magicHeading: "Вхід до Study Austria", magicBody: "Натисніть кнопку нижче, щоб увійти. Посилання дійсне 30 хвилин. Якщо ви його не запитували, просто проігноруйте цей лист.", magicCta: "Увійти",
    resetSubject: "Скидання пароля", resetHeading: "Скидання пароля", resetBody: "Натисніть кнопку нижче, щоб встановити новий пароль. Посилання дійсне 1 годину.", resetCta: "Встановити новий пароль",
    verifySubject: "Підтвердіть e-mail", verifyHeading: "Підтвердіть адресу e-mail", verifyBody: "Підтвердіть адресу, щоб ми могли надсилати важливі новини щодо вашої справи.", verifyCta: "Підтвердити",
    inviteSubject: "Для вас створено службовий акаунт", inviteHeading: "Ласкаво просимо до команди", inviteBody: "Адміністратор створив для вас службовий акаунт. Встановіть пароль, щоб увійти. Посилання дійсне 7 днів.", inviteCta: "Встановити пароль",
    genericCta: "Відкрити особистий кабінет",
  },
  de: {
    footer: "Wir bieten Orientierung und Unterstützung bei der Vorbereitung von Unterlagen. Wir sind keine Rechtsanwälte, leisten keine Rechtsberatung und vertreten Sie nicht vor Behörden. Alle Anträge reichen Sie selbst ein.",
    magicSubject: "Ihr Anmeldelink", magicHeading: "Bei Study Austria anmelden", magicBody: "Klicken Sie auf die Schaltfläche, um sich anzumelden. Der Link ist 30 Minuten gültig. Falls Sie ihn nicht angefordert haben, ignorieren Sie diese E-Mail.", magicCta: "Anmelden",
    resetSubject: "Passwort zurücksetzen", resetHeading: "Passwort zurücksetzen", resetBody: "Klicken Sie auf die Schaltfläche, um ein neues Passwort festzulegen. Der Link ist 1 Stunde gültig.", resetCta: "Neues Passwort festlegen",
    verifySubject: "E-Mail bestätigen", verifyHeading: "E-Mail-Adresse bestätigen", verifyBody: "Bitte bestätigen Sie Ihre E-Mail-Adresse, damit wir Ihnen wichtige Neuigkeiten zu Ihrem Fall senden können.", verifyCta: "Bestätigen",
    inviteSubject: "Ihr Mitarbeiterkonto", inviteHeading: "Willkommen im Team", inviteBody: "Ein Admin hat ein Mitarbeiterkonto für Sie angelegt. Legen Sie ein Passwort fest, um sich anzumelden. Der Link ist 7 Tage gültig.", inviteCta: "Passwort festlegen",
    genericCta: "Konto öffnen",
  },
};
