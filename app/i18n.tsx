import { createContext, ReactNode, useContext, useEffect, useState } from "react";

export type Language = "en" | "uk" | "pl";

const translations = {
  uk: {
    "Today": "Сьогодні", "Schedule": "Розклад", "Add new": "Додати", "Deadlines": "Дедлайни", "More": "Більше",
    "Log in": "Увійти", "Create account": "Створити акаунт", "Welcome back": "З поверненням", "Create your account": "Створіть акаунт",
    "Email": "Електронна пошта", "Password": "Пароль", "Forgot password?": "Забули пароль?", "New here?": "Вперше тут?",
    "Already have an account?": "Вже маєте акаунт?", "Please wait…": "Зачекайте…", "Password reset email sent.": "Лист для скидання пароля надіслано.",
    "Enter your email address first.": "Спочатку введіть електронну адресу.", "Check your email to confirm your account, then log in.": "Підтвердьте акаунт у листі, а потім увійдіть.",
    "Your timetable, deadlines and daily plan—private to your account.": "Ваш розклад, дедлайни та план дня — приватні для вашого акаунта.",
    "Your schedule": "Ваш розклад", "Import USOS / ICS": "Імпортувати USOS / ICS", "This week": "Цей тиждень", "Weekend": "Вихідні",
    "Class-free day": "День без занять", "No timetable": "Немає розкладу", "No timetable imported": "Розклад не імпортовано", "Import timetable": "Імпортувати розклад",
    "Selected day": "Обраний день", "First class": "Перше заняття", "Last class ends": "Останнє заняття закінчується", "Total breaks": "Усього перерв",
    "Home round trip": "Дорога додому й назад", "Source": "Джерело", "Not imported": "Не імпортовано", "Imported + manual": "Імпортовані + вручну",
    "Everything that needs your attention, in one place.": "Усе, що потребує вашої уваги, в одному місці.", "Add deadline": "Додати дедлайн",
    "Total": "Усього", "Open": "Активні", "High priority": "Високий пріоритет", "Coming up": "Незабаром", "No deadlines yet": "Дедлайнів поки немає",
    "Your deadlines will appear here after you add them.": "Ваші дедлайни з’являться тут після додавання.", "Add your first deadline": "Додати перший дедлайн", "Edit": "Редагувати",
    "Settings and services that power your daily plan.": "Налаштування та сервіси для вашого щоденного плану.", "Edit profile": "Редагувати профіль",
    "Import university timetable": "Імпортувати розклад університету", "Home & university": "Дім і університет", "Route to university": "Маршрут до університету",
    "Transport pass": "Проїзний", "Notifications": "Сповіщення", "Log out": "Вийти", "Dark mode": "Темна тема", "Language": "Мова",
    "Reduce glare in the evening": "Менше яскравості ввечері", "Sign out of this account": "Вийти з цього акаунта", "Connected · saved on this device": "Підключено · збережено на пристрої",
    "Connect USOS or an ICS file": "Підключіть USOS або файл ICS", "Save changes": "Зберегти зміни", "Close": "Закрити", "Done": "Готово",
    "What are you adding?": "Що ви додаєте?", "Deadline": "Дедлайн", "Class": "Заняття", "Exam": "Іспит", "Pickup": "Отримання",
    "Add to schedule": "Додати до розкладу", "Delete": "Видалити", "Edit entry": "Редагувати запис",
    "Professor": "Викладач", "Topic": "Тема", "Room": "Аудиторія", "Date": "Дата", "Time": "Час", "Type": "Тип", "Location": "Місце",
    "English": "English", "Ukrainian": "Українська", "Polish": "Polski"
  },
  pl: {
    "Today": "Dzisiaj", "Schedule": "Plan", "Add new": "Dodaj", "Deadlines": "Terminy", "More": "Więcej",
    "Log in": "Zaloguj się", "Create account": "Utwórz konto", "Welcome back": "Witaj ponownie", "Create your account": "Utwórz konto",
    "Email": "E-mail", "Password": "Hasło", "Forgot password?": "Nie pamiętasz hasła?", "New here?": "Jesteś tu nowy?",
    "Already have an account?": "Masz już konto?", "Please wait…": "Proszę czekać…", "Password reset email sent.": "Wysłano wiadomość do resetowania hasła.",
    "Enter your email address first.": "Najpierw wpisz adres e-mail.", "Check your email to confirm your account, then log in.": "Potwierdź konto w wiadomości e-mail, a następnie się zaloguj.",
    "Your timetable, deadlines and daily plan—private to your account.": "Twój plan, terminy i plan dnia — prywatne dla Twojego konta.",
    "Your schedule": "Twój plan", "Import USOS / ICS": "Importuj USOS / ICS", "This week": "Ten tydzień", "Weekend": "Weekend",
    "Class-free day": "Dzień bez zajęć", "No timetable": "Brak planu", "No timetable imported": "Nie zaimportowano planu", "Import timetable": "Importuj plan",
    "Selected day": "Wybrany dzień", "First class": "Pierwsze zajęcia", "Last class ends": "Koniec ostatnich zajęć", "Total breaks": "Łącznie przerw",
    "Home round trip": "Podróż do domu i z powrotem", "Source": "Źródło", "Not imported": "Nie zaimportowano", "Imported + manual": "Importowane + ręczne",
    "Everything that needs your attention, in one place.": "Wszystko, co wymaga Twojej uwagi, w jednym miejscu.", "Add deadline": "Dodaj termin",
    "Total": "Łącznie", "Open": "Otwarte", "High priority": "Wysoki priorytet", "Coming up": "Nadchodzące", "No deadlines yet": "Brak terminów",
    "Your deadlines will appear here after you add them.": "Twoje terminy pojawią się tutaj po ich dodaniu.", "Add your first deadline": "Dodaj pierwszy termin", "Edit": "Edytuj",
    "Settings and services that power your daily plan.": "Ustawienia i usługi wspierające Twój codzienny plan.", "Edit profile": "Edytuj profil",
    "Import university timetable": "Importuj plan uczelni", "Home & university": "Dom i uczelnia", "Route to university": "Trasa na uczelnię",
    "Transport pass": "Bilet okresowy", "Notifications": "Powiadomienia", "Log out": "Wyloguj się", "Dark mode": "Tryb ciemny", "Language": "Język",
    "Reduce glare in the evening": "Mniej światła wieczorem", "Sign out of this account": "Wyloguj się z tego konta", "Connected · saved on this device": "Połączono · zapisano na urządzeniu",
    "Connect USOS or an ICS file": "Połącz USOS lub plik ICS", "Save changes": "Zapisz zmiany", "Close": "Zamknij", "Done": "Gotowe",
    "What are you adding?": "Co dodajesz?", "Deadline": "Termin", "Class": "Zajęcia", "Exam": "Egzamin", "Pickup": "Odbiór",
    "Add to schedule": "Dodaj do planu", "Delete": "Usuń", "Edit entry": "Edytuj wpis",
    "Professor": "Prowadzący", "Topic": "Temat", "Room": "Sala", "Date": "Data", "Time": "Czas", "Type": "Typ", "Location": "Lokalizacja",
    "English": "English", "Ukrainian": "Українська", "Polish": "Polski"
  }
} as const;

type TranslationKey = keyof typeof translations.uk;
type I18nValue = { language: Language; setLanguage: (language: Language) => void; t: (key: TranslationKey | string) => string };
const I18nContext = createContext<I18nValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(() => (localStorage.getItem("campus:language") as Language) || "en");
  useEffect(() => { localStorage.setItem("campus:language", language); document.documentElement.lang = language; }, [language]);
  const t = (key: TranslationKey | string) => language === "en" ? key : (translations[language] as Record<string, string>)[key] || key;
  return <I18nContext.Provider value={{language, setLanguage, t}}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used within LanguageProvider");
  return value;
}
