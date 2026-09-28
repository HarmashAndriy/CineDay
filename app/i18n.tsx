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
    "Timetable": "Розклад", "Day summary": "Підсумок дня", "Nothing is scheduled for this day. The day is yours.": "На цей день нічого не заплановано. День вільний.",
    "Import your USOS calendar to fill this week automatically.": "Імпортуйте календар USOS, щоб автоматично заповнити цей тиждень.", "class": "заняття", "classes": "заняття",
    "Selected day": "Обраний день", "First class": "Перше заняття", "Last class ends": "Останнє заняття закінчується", "Total breaks": "Усього перерв",
    "Home round trip": "Дорога додому й назад", "Source": "Джерело", "Not imported": "Не імпортовано", "Imported + manual": "Імпортовані + вручну",
    "Everything that needs your attention, in one place.": "Усе, що потребує вашої уваги, в одному місці.", "Add deadline": "Додати дедлайн",
    "Total": "Усього", "Open": "Активні", "High priority": "Високий пріоритет", "Coming up": "Незабаром", "No deadlines yet": "Дедлайнів поки немає",
    "Workload": "Навантаження", "Your deadlines": "Ваші дедлайни", "Added": "Додано", "High": "Високий", "Medium": "Середній", "Normal": "Звичайний",
    "Your deadlines will appear here after you add them.": "Ваші дедлайни з’являться тут після додавання.", "Add your first deadline": "Додати перший дедлайн", "Edit": "Редагувати",
    "Settings and services that power your daily plan.": "Налаштування та сервіси для вашого щоденного плану.", "Edit profile": "Редагувати профіль",
    "Import university timetable": "Імпортувати розклад університету", "Home & university": "Дім і університет", "Route to university": "Маршрут до університету",
    "Transport pass": "Проїзний", "Notifications": "Сповіщення", "Log out": "Вийти", "Dark mode": "Темна тема", "Language": "Мова",
    "Reduce glare in the evening": "Менше яскравості ввечері", "Sign out of this account": "Вийти з цього акаунта", "Connected · saved on this device": "Підключено · збережено на пристрої",
    "Connect USOS or an ICS file": "Підключіть USOS або файл ICS", "Save changes": "Зберегти зміни", "Close": "Закрити", "Done": "Готово",
    "What are you adding?": "Що ви додаєте?", "Deadline": "Дедлайн", "Class": "Заняття", "Exam": "Іспит", "Pickup": "Отримання",
    "Add to schedule": "Додати до розкладу", "Delete": "Видалити", "Edit entry": "Редагувати запис",
    "Professor": "Викладач", "Topic": "Тема", "Room": "Аудиторія", "Date": "Дата", "Time": "Час", "Type": "Тип", "Location": "Місце",
    "Today is class-free. Your time is yours.": "Сьогодні занять немає. Цей час — ваш.", "Import your timetable to plan the day around your classes.": "Імпортуйте розклад, щоб спланувати день навколо занять.",
    "No classes today": "Сьогодні занять немає", "View timetable": "Переглянути розклад", "Today's plan": "План на сьогодні", "Your classes at a glance": "Ваші заняття одним поглядом", "A clear day": "Вільний день", "Full schedule": "Повний розклад",
    "No university commitments": "Немає справ в університеті", "Upcoming": "Незабаром", "Add one when you have something due.": "Додайте, коли з’явиться важливий термін.", "View all deadlines": "Переглянути всі дедлайни",
    "Before you leave": "Перед виходом", "Ready for campus?": "Готові до університету?", "No campus prep": "Не потрібно готуватися", "Nothing to pack today": "Сьогодні нічого не потрібно брати", "Your checklist will return on your next class day.": "Список повернеться в наступний навчальний день.",
    "Tomorrow": "Завтра", "Tomorrow is class-free": "Завтра занять немає", "No university classes are scheduled.": "Університетських занять не заплановано.",
    "English": "English", "Ukrainian": "Українська", "Polish": "Polski",
    "Profile": "Профіль", "About you": "Про вас", "Travel": "Поїздки", "Public transport": "Громадський транспорт", "Your transport pass": "Ваш проїзний", "Reminders": "Нагадування", "Home location": "Домашня адреса", "University location": "Адреса університету", "Typical one-way trip (minutes)": "Звичайна поїздка в один бік (хвилини)", "Use current location": "Використати поточне місце", "Current location requires HTTPS": "Потрібне безпечне з’єднання", "Current location requires a secure connection.": "Для поточного місця потрібне безпечне з’єднання.", "Location is not available on this device.": "Геолокація недоступна на цьому пристрої.", "Finding your address…": "Шукаємо вашу адресу…", "My current location": "Моє поточне місце", "Home location updated.": "Домашню адресу оновлено.", "Location permission was not granted. You can enter your address instead.": "Доступ до геолокації не надано. Введіть адресу вручну.", "Used for local weather, live transit directions, leave times and gap planning.": "Використовується для місцевої погоди, маршрутів, часу виходу та планування перерв.", "Campus uses the public timetable first and this estimate whenever a live route is unavailable.": "Campus спочатку використовує розклад транспорту, а цю оцінку — коли актуальний маршрут недоступний.",
    "Device alerts are enabled": "Сповіщення на пристрої ввімкнено", "Device alerts are blocked": "Сповіщення на пристрої заблоковано", "Device alerts are unavailable": "Сповіщення на пристрої недоступні", "Enable device alerts": "Увімкнути сповіщення на пристрої",
    "Campus can show reminders on this device while the app is active.": "Campus може показувати нагадування на цьому пристрої, поки застосунок активний.", "Allow notifications for Campus in your browser or phone settings.": "Дозвольте сповіщення Campus у налаштуваннях браузера або телефону.", "You will still see reminders inside Campus.": "Ви й надалі бачитимете нагадування всередині Campus.", "Allow Campus to show deadline, leave-time and tomorrow reminders.": "Дозвольте Campus показувати нагадування про дедлайни, час виходу та завтрашній день.",
    "Enable": "Увімкнути", "Test": "Тест", "Leave-time alerts": "Нагадування про вихід", "Know when to head out": "Дізнайтеся, коли час вирушати", "Deadline reminders": "Нагадування про дедлайни", "One day and two hours before": "За день і за дві години", "Tomorrow overview": "Огляд завтрашнього дня", "Every evening at 20:00": "Щовечора о 20:00",
    "Missed reminders appear the next time you open Campus. Fully closed background alerts will be added with server push.": "Пропущені нагадування з’являться наступного разу, коли ви відкриєте Campus. Фонові сповіщення після повного закриття з’являться разом із серверною доставкою.", "Campus reminders are on": "Нагадування Campus увімкнено", "You will receive the reminders enabled below.": "Ви отримуватимете нагадування, увімкнені нижче.", "Test reminder": "Тестове нагадування", "Campus notifications are working on this device.": "Сповіщення Campus працюють на цьому пристрої.", "View reminder": "Переглянути", "Dismiss": "Закрити"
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
    "Timetable": "Plan zajęć", "Day summary": "Podsumowanie dnia", "Nothing is scheduled for this day. The day is yours.": "Na ten dzień nic nie zaplanowano. Masz wolny dzień.",
    "Import your USOS calendar to fill this week automatically.": "Zaimportuj kalendarz USOS, aby automatycznie uzupełnić ten tydzień.", "class": "zajęcia", "classes": "zajęcia",
    "Selected day": "Wybrany dzień", "First class": "Pierwsze zajęcia", "Last class ends": "Koniec ostatnich zajęć", "Total breaks": "Łącznie przerw",
    "Home round trip": "Podróż do domu i z powrotem", "Source": "Źródło", "Not imported": "Nie zaimportowano", "Imported + manual": "Importowane + ręczne",
    "Everything that needs your attention, in one place.": "Wszystko, co wymaga Twojej uwagi, w jednym miejscu.", "Add deadline": "Dodaj termin",
    "Total": "Łącznie", "Open": "Otwarte", "High priority": "Wysoki priorytet", "Coming up": "Nadchodzące", "No deadlines yet": "Brak terminów",
    "Workload": "Obciążenie", "Your deadlines": "Twoje terminy", "Added": "Dodano", "High": "Wysoki", "Medium": "Średni", "Normal": "Zwykły",
    "Your deadlines will appear here after you add them.": "Twoje terminy pojawią się tutaj po ich dodaniu.", "Add your first deadline": "Dodaj pierwszy termin", "Edit": "Edytuj",
    "Settings and services that power your daily plan.": "Ustawienia i usługi wspierające Twój codzienny plan.", "Edit profile": "Edytuj profil",
    "Import university timetable": "Importuj plan uczelni", "Home & university": "Dom i uczelnia", "Route to university": "Trasa na uczelnię",
    "Transport pass": "Bilet okresowy", "Notifications": "Powiadomienia", "Log out": "Wyloguj się", "Dark mode": "Tryb ciemny", "Language": "Język",
    "Reduce glare in the evening": "Mniej światła wieczorem", "Sign out of this account": "Wyloguj się z tego konta", "Connected · saved on this device": "Połączono · zapisano na urządzeniu",
    "Connect USOS or an ICS file": "Połącz USOS lub plik ICS", "Save changes": "Zapisz zmiany", "Close": "Zamknij", "Done": "Gotowe",
    "What are you adding?": "Co dodajesz?", "Deadline": "Termin", "Class": "Zajęcia", "Exam": "Egzamin", "Pickup": "Odbiór",
    "Add to schedule": "Dodaj do planu", "Delete": "Usuń", "Edit entry": "Edytuj wpis",
    "Professor": "Prowadzący", "Topic": "Temat", "Room": "Sala", "Date": "Data", "Time": "Czas", "Type": "Typ", "Location": "Lokalizacja",
    "Today is class-free. Your time is yours.": "Dzisiaj nie ma zajęć. Ten czas należy do Ciebie.", "Import your timetable to plan the day around your classes.": "Zaimportuj plan, aby zaplanować dzień wokół zajęć.",
    "No classes today": "Dzisiaj nie ma zajęć", "View timetable": "Zobacz plan", "Today's plan": "Plan na dziś", "Your classes at a glance": "Twoje zajęcia w skrócie", "A clear day": "Wolny dzień", "Full schedule": "Pełny plan",
    "No university commitments": "Brak obowiązków na uczelni", "Upcoming": "Nadchodzące", "Add one when you have something due.": "Dodaj termin, gdy coś będzie do zrobienia.", "View all deadlines": "Zobacz wszystkie terminy",
    "Before you leave": "Przed wyjściem", "Ready for campus?": "Gotowy na uczelnię?", "No campus prep": "Bez przygotowań", "Nothing to pack today": "Dzisiaj nic nie musisz pakować", "Your checklist will return on your next class day.": "Lista wróci w następnym dniu zajęć.",
    "Tomorrow": "Jutro", "Tomorrow is class-free": "Jutro nie ma zajęć", "No university classes are scheduled.": "Nie zaplanowano zajęć na uczelni.",
    "English": "English", "Ukrainian": "Українська", "Polish": "Polski",
    "Profile": "Profil", "About you": "O Tobie", "Travel": "Podróż", "Public transport": "Transport publiczny", "Your transport pass": "Twój bilet okresowy", "Reminders": "Przypomnienia", "Home location": "Adres domowy", "University location": "Adres uczelni", "Typical one-way trip (minutes)": "Typowy czas podróży w jedną stronę (minuty)", "Use current location": "Użyj bieżącej lokalizacji", "Current location requires HTTPS": "Wymagane jest bezpieczne połączenie", "Current location requires a secure connection.": "Bieżąca lokalizacja wymaga bezpiecznego połączenia.", "Location is not available on this device.": "Lokalizacja nie jest dostępna na tym urządzeniu.", "Finding your address…": "Wyszukiwanie adresu…", "My current location": "Moja bieżąca lokalizacja", "Home location updated.": "Adres domowy został zaktualizowany.", "Location permission was not granted. You can enter your address instead.": "Nie przyznano dostępu do lokalizacji. Możesz wpisać adres ręcznie.", "Used for local weather, live transit directions, leave times and gap planning.": "Używany do lokalnej pogody, tras, czasu wyjścia i planowania przerw.", "Campus uses the public timetable first and this estimate whenever a live route is unavailable.": "Campus najpierw korzysta z rozkładu transportu, a z tej wartości, gdy aktualna trasa jest niedostępna.",
    "Device alerts are enabled": "Powiadomienia na urządzeniu są włączone", "Device alerts are blocked": "Powiadomienia na urządzeniu są zablokowane", "Device alerts are unavailable": "Powiadomienia na urządzeniu są niedostępne", "Enable device alerts": "Włącz powiadomienia na urządzeniu",
    "Campus can show reminders on this device while the app is active.": "Campus może wyświetlać przypomnienia na tym urządzeniu, gdy aplikacja jest aktywna.", "Allow notifications for Campus in your browser or phone settings.": "Zezwól na powiadomienia Campus w ustawieniach przeglądarki lub telefonu.", "You will still see reminders inside Campus.": "Nadal będziesz widzieć przypomnienia wewnątrz Campus.", "Allow Campus to show deadline, leave-time and tomorrow reminders.": "Zezwól Campus na przypomnienia o terminach, wyjściu i jutrzejszym planie.",
    "Enable": "Włącz", "Test": "Test", "Leave-time alerts": "Przypomnienia o wyjściu", "Know when to head out": "Dowiedz się, kiedy trzeba wyjść", "Deadline reminders": "Przypomnienia o terminach", "One day and two hours before": "Dzień i dwie godziny wcześniej", "Tomorrow overview": "Jutrzejszy plan", "Every evening at 20:00": "Codziennie o 20:00",
    "Missed reminders appear the next time you open Campus. Fully closed background alerts will be added with server push.": "Pominięte przypomnienia pojawią się przy następnym otwarciu Campus. Powiadomienia po całkowitym zamknięciu zostaną dodane wraz z wysyłką serwerową.", "Campus reminders are on": "Przypomnienia Campus są włączone", "You will receive the reminders enabled below.": "Otrzymasz przypomnienia włączone poniżej.", "Test reminder": "Przypomnienie testowe", "Campus notifications are working on this device.": "Powiadomienia Campus działają na tym urządzeniu.", "View reminder": "Zobacz", "Dismiss": "Zamknij"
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
