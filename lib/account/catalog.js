function define(operation) {
  return {
    mcp: true,
    mutates: false,
    auth: "member",
    args: {},
    ...operation,
  };
}

const id = { type: "string", in: "path", required: true, description: "Id ankiety" };
const collectorId = { type: "string", in: "path", required: true, description: "Id kolektora" };
const revisionId = { type: "string", in: "path", required: true, description: "Id wersji" };
const keyId = { type: "string", in: "path", required: true, description: "Id klucza API" };

export const AUTH_LABELS = {
  public: "Bez logowania",
  member: "Członek zespołu",
  write: "Właściciel lub edytor",
  owner: "Właściciel",
};

export const GROUP_TEXT = {
  Sesja: "Logowanie ustawia ciasteczko ankiety_session. Te operacje nie są narzędziami MCP.",
  Konto: "Bieżący użytkownik i aktywny zespół.",
  Zespół: "Nazwa, osoby i zaproszenia. Poza przełączeniem zespołu wymaga właściciela.",
  Poczta: "SMTP zespołu. Hasło nigdy nie wraca w odpowiedzi.",
  Oddziały: "Katalog oddziałów zespołu używany w pytaniu „Wybierz oddział”. Import i przywracanie wersji wymaga właściciela.",
  Zużycie: "Liczniki dzienne zespołu. Limity są pokazowe i nie blokują operacji.",
  "Klucze API": "Klucz Bearer tworzy właściciel. Działa z jego aktualną rolą w zespole, dla którego powstał.",
  Ankiety: "Tworzenie, treść, publikacja i historia wersji.",
  Zbieranie: "Kolektory, odbiorcy i wysyłka zaproszeń.",
  Wyniki: "Odczyt odpowiedzi, eksport pliku i podsumowanie AI.",
  Respondent: "Wypełnianie ankiety bez konta. Agent i MCP ich nie wywołują.",
};

export const ACCOUNT_OPERATIONS = [
  define({
    name: "login",
    method: "POST",
    path: "/api/auth/login",
    auth: "public",
    mcp: false,
    mutates: true,
    group: "Sesja",
    summary: "Loguje użytkownika i ustawia ciasteczko sesji.",
    args: {
      email: { type: "string", in: "body", required: true, description: "E-mail", example: "anna@firma.pl" },
      password: { type: "string", in: "body", required: true, description: "Hasło" },
    },
  }),
  define({
    name: "register",
    method: "POST",
    path: "/api/auth/register",
    auth: "public",
    mcp: false,
    mutates: true,
    group: "Sesja",
    summary: "Zakłada konto, zespół i sesję. Z tokenem zaproszenia dołącza do istniejącego zespołu.",
    args: {
      name: { type: "string", in: "body", required: true, description: "Imię", example: "Anna" },
      email: { type: "string", in: "body", required: true, description: "E-mail", example: "anna@firma.pl" },
      password: { type: "string", in: "body", required: true, description: "Hasło, co najmniej 8 znaków" },
      teamName: { type: "string", in: "body", description: "Nazwa nowego zespołu" },
      inviteToken: { type: "string", in: "body", description: "Token zaproszenia" },
    },
  }),
  define({
    name: "logout",
    method: "POST",
    path: "/api/auth/logout",
    auth: "public",
    mcp: false,
    mutates: true,
    group: "Sesja",
    summary: "Kończy sesję przeglądarki.",
  }),
  define({
    name: "get_me",
    method: "GET",
    path: "/api/me",
    group: "Konto",
    summary: "Zwraca użytkownika, rolę i zespoły.",
  }),
  define({
    name: "get_team",
    method: "GET",
    path: "/api/team",
    group: "Zespół",
    summary: "Zwraca zespół, członków i — dla właściciela — oczekujące zaproszenia.",
  }),
  define({
    name: "switch_team",
    method: "POST",
    path: "/api/team",
    action: "switch",
    mutates: true,
    group: "Zespół",
    summary: "Przełącza aktywny zespół w sesji przeglądarki.",
    note: "Klucz API jest przypisany do jednego zespołu i nie przełącza sesji.",
    args: {
      teamId: { type: "string", in: "body", required: true, description: "Id zespołu" },
    },
  }),
  define({
    name: "rename_team",
    method: "POST",
    path: "/api/team",
    action: "rename",
    auth: "owner",
    mutates: true,
    group: "Zespół",
    summary: "Zmienia nazwę aktywnego zespołu.",
    args: {
      name: { type: "string", in: "body", required: true, description: "Nowa nazwa", example: "Zespół badań" },
    },
  }),
  define({
    name: "invite_member",
    method: "POST",
    path: "/api/team",
    action: "invite",
    auth: "owner",
    mutates: true,
    group: "Zespół",
    summary: "Zaprasza osobę do zespołu i zwraca link.",
    args: {
      email: { type: "string", in: "body", required: true, description: "E-mail", example: "jan@firma.pl" },
      role: { type: "string", in: "body", required: true, enum: ["editor", "viewer"], description: "Rola", example: "editor" },
    },
  }),
  define({
    name: "change_member_role",
    method: "POST",
    path: "/api/team",
    action: "role",
    auth: "owner",
    mutates: true,
    group: "Zespół",
    summary: "Zmienia rolę członka, poza właścicielem.",
    args: {
      userId: { type: "string", in: "body", required: true, description: "Id użytkownika" },
      role: { type: "string", in: "body", required: true, enum: ["editor", "viewer"], description: "Nowa rola", example: "viewer" },
    },
  }),
  define({
    name: "remove_member",
    method: "POST",
    path: "/api/team",
    action: "remove",
    auth: "owner",
    mutates: true,
    group: "Zespół",
    summary: "Usuwa członka z zespołu.",
    args: {
      userId: { type: "string", in: "body", required: true, description: "Id użytkownika" },
    },
  }),
  define({
    name: "revoke_invite",
    method: "POST",
    path: "/api/team",
    action: "revoke",
    auth: "owner",
    mutates: true,
    group: "Zespół",
    summary: "Cofa oczekujące zaproszenie.",
    args: {
      inviteId: { type: "string", in: "body", required: true, description: "Id zaproszenia" },
    },
  }),
  define({
    name: "accept_invite",
    method: "POST",
    path: "/api/invites/accept",
    mutates: true,
    group: "Zespół",
    summary: "Przyjmuje zaproszenie zalogowanym adresem e-mail.",
    args: {
      token: { type: "string", in: "body", required: true, description: "Token z linku zaproszenia" },
    },
  }),
  define({
    name: "get_mail_settings",
    method: "GET",
    path: "/api/settings/mail",
    auth: "owner",
    group: "Poczta",
    summary: "Zwraca tryb poczty i publiczne pola SMTP.",
  }),
  define({
    name: "save_mail_settings",
    method: "PUT",
    path: "/api/settings/mail",
    auth: "owner",
    mutates: true,
    group: "Poczta",
    summary: "Zapisuje własny SMTP zespołu.",
    args: {
      host: { type: "string", in: "body", required: true, description: "Host SMTP", example: "smtp.firma.pl" },
      port: { type: "number", in: "body", required: true, description: "Port", example: 587 },
      user: { type: "string", in: "body", description: "Login, pusty gdy serwer go nie wymaga" },
      password: { type: "string", in: "body", description: "Hasło. Puste zostawia dotychczasowe." },
      from: { type: "string", in: "body", required: true, description: "Nadawca", example: "Ankiety <ankiety@firma.pl>" },
    },
  }),
  define({
    name: "delete_mail_settings",
    method: "DELETE",
    path: "/api/settings/mail",
    auth: "owner",
    mutates: true,
    group: "Poczta",
    summary: "Usuwa własny SMTP.",
  }),
  define({
    name: "send_test_mail",
    method: "POST",
    path: "/api/settings/mail",
    auth: "owner",
    group: "Poczta",
    summary: "Wysyła wiadomość testową na e-mail zalogowanej osoby.",
  }),
  define({
    name: "list_branch_imports",
    method: "GET",
    path: "/api/settings/branches",
    group: "Oddziały",
    summary: "Aktywny katalog oddziałów i historia wersji pliku CSV.",
  }),
  define({
    name: "preview_branch_import",
    method: "POST",
    path: "/api/settings/branches/preview",
    auth: "owner",
    group: "Oddziały",
    summary: "Odczytuje CSV i proponuje przypisanie kolumn. Nie zapisuje wersji.",
    args: {
      csv: { type: "string", in: "body", required: true, description: "Treść pliku CSV" },
      filename: { type: "string", in: "body", description: "Nazwa pliku" },
    },
  }),
  define({
    name: "import_branches",
    method: "POST",
    path: "/api/settings/branches",
    auth: "owner",
    mutates: true,
    group: "Oddziały",
    summary: "Zapisuje nową wersję oddziałów i ustawia ją jako aktywną. Starsze wersje zostają.",
    args: {
      csv: { type: "string", in: "body", required: true, description: "Treść pliku CSV" },
      filename: { type: "string", in: "body", description: "Nazwa pliku" },
      mapping: {
        type: "object",
        in: "body",
        required: true,
        description: "Przypisanie pól do nagłówków. Pusty string oznacza brak kolumny. name jest wymagane.",
        example: { name: "Sklep", street: "Ulica", postalCode: "Kod", city: "Miasto", latitude: "Lat", longitude: "Lng" },
      },
    },
  }),
  define({
    name: "activate_branch_import",
    method: "POST",
    path: "/api/settings/branches/{id}/activate",
    auth: "owner",
    mutates: true,
    group: "Oddziały",
    summary: "Przywraca wcześniejszą wersję oddziałów jako aktywną.",
    args: {
      id: { type: "string", in: "path", required: true, description: "Id wersji importu oddziałów" },
    },
  }),
  define({
    name: "get_usage",
    method: "GET",
    path: "/api/settings/usage",
    group: "Zużycie",
    summary: "Dzienne zużycie tokenów, wysłanych ankiet, e-maili, operacji API i przechowywanych danych.",
    note: "Limity w odpowiedzi są pokazowe i nie blokują operacji.",
    args: {
      from: { type: "string", in: "query", description: "Data od, RRRR-MM-DD", example: "2026-11-01" },
      to: { type: "string", in: "query", description: "Data do, RRRR-MM-DD", example: "2026-11-28" },
      teamId: { type: "string", in: "query", description: "Id zespołu. Sesja panelu może wybrać dowolny zespół użytkownika. Klucz API zostaje przy swoim zespole." },
      surveyId: { type: "string", in: "query", description: "Id ankiety. Puste oznacza wszystkie, none oznacza zdarzenia bez ankiety." },
    },
  }),
  define({
    name: "list_api_keys",
    method: "GET",
    path: "/api/keys",
    auth: "owner",
    group: "Klucze API",
    summary: "Lista kluczy zespołu, bez sekretu.",
  }),
  define({
    name: "create_api_key",
    method: "POST",
    path: "/api/keys",
    auth: "owner",
    mutates: true,
    group: "Klucze API",
    summary: "Tworzy klucz API. Surowa wartość wraca tylko w tej odpowiedzi.",
    args: {
      name: { type: "string", in: "body", required: true, description: "Nazwa klucza", example: "Cursor" },
    },
  }),
  define({
    name: "delete_api_key",
    method: "DELETE",
    path: "/api/keys/{id}",
    auth: "owner",
    mutates: true,
    group: "Klucze API",
    summary: "Usuwa klucz API zespołu.",
    args: { id: keyId },
  }),
  define({
    name: "list_surveys",
    method: "GET",
    path: "/api/surveys",
    group: "Ankiety",
    summary: "Lista ankiet aktywnego zespołu z liczbą odpowiedzi.",
  }),
  define({
    name: "create_survey",
    method: "POST",
    path: "/api/surveys",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Tworzy pustą ankietę albo generuje ją z opisu lub pliku.",
    note: "Bez prompt i bez pliku powstaje pusta ankieta. Sam plik wystarczy, żeby ułożyć ankietę. Plik nie jest zapisywany. Zbieranie odpowiedzi jest od razu włączone.",
    args: {
      prompt: { type: "string", in: "body", description: "Opis badania dla AI. Od 10 znaków, chyba że jest plik.", example: "Krótka ankieta satysfakcji po zakupie, pięć pytań" },
      filename: { type: "string", in: "body", description: "Nazwa pliku z kontekstem. Dozwolone: txt, md, csv, pdf, docx, xls, xlsx.", example: "brief.pdf" },
      contentBase64: { type: "string", in: "body", description: "Zawartość pliku w base64, bez prefiksu data:. Najwyżej 5 MB." },
    },
  }),
  define({
    name: "import_survey",
    method: "POST",
    path: "/api/surveys/import",
    auth: "write",
    mutates: true,
    body: "raw",
    group: "Ankiety",
    summary: "Importuje ankietę z pliku JSON formatu webankieta.",
    args: {
      format: { type: "string", in: "body", required: true, enum: ["webankieta"], description: "Format pliku", example: "webankieta" },
      version: { type: "number", in: "body", required: true, description: "Wersja pliku", example: 1 },
      title: { type: "string", in: "body", required: true, description: "Tytuł", example: "Badanie satysfakcji" },
      description: { type: "string", in: "body", description: "Opis" },
      status: { type: "string", in: "body", enum: ["draft", "open", "closed"], description: "open włącza zbieranie, closed je wyłącza. Wartość draft jest zapisywana jako closed." },
      theme: { type: "object", in: "body", description: "Wygląd" },
      pages: { type: "array", in: "body", required: true, description: "Strony i pytania" },
      i18n: { type: "object", in: "body", description: "Języki i tłumaczenia" },
    },
  }),
  define({
    name: "get_survey",
    method: "GET",
    path: "/api/surveys/{id}",
    group: "Ankiety",
    summary: "Zwraca ankietę i kolektory. Przy kolektorze e-mail podaje liczbę odbiorców i wypełnień, bez pełnej listy.",
    note: "Hasła kolektorów widzą właściciel i edytor. Listę odbiorców zwraca list_recipients.",
    args: { id },
  }),
  define({
    name: "update_survey",
    method: "PATCH",
    path: "/api/surveys/{id}",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Włącza albo wyłącza zbieranie albo zapisuje kopię roboczą treści i wyglądu.",
    args: {
      id,
      status: { type: "string", in: "body", enum: ["draft", "open", "closed"], description: "open włącza zbieranie, closed je wyłącza. Wartość draft jest zapisywana jako closed." },
      title: { type: "string", in: "body", description: "Tytuł kopii roboczej" },
      description: { type: "string", in: "body", description: "Opis kopii roboczej" },
      pages: { type: "array", in: "body", description: "Strony kopii roboczej" },
      variables: { type: "array", in: "body", description: "Zmienne ankiety: pola ukryte, score i przypisania" },
      theme: { type: "object", in: "body", description: "Wygląd kopii roboczej" },
    },
  }),
  define({
    name: "publish_survey",
    method: "POST",
    path: "/api/surveys/{id}/publish",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Publikuje kopię roboczą: pytania, wygląd, logo i języki.",
    args: { id },
  }),
  define({
    name: "discard_draft",
    method: "POST",
    path: "/api/surveys/{id}/draft/discard",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Odrzuca nieopublikowaną kopię roboczą.",
    args: { id },
  }),
  define({
    name: "set_survey_versioning",
    method: "PATCH",
    path: "/api/surveys/{id}/versioning",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Włącza albo wyłącza wersjonowanie ankiety.",
    note: "Wyłączenie zapisuje bieżącą kopię roboczą od razu na żywo i nie tworzy nowej wersji. Włączenie zapisuje jeden punkt historii, gdy treść na żywo różni się od ostatniej wersji. Dalsze edycje znów czekają na publikację.",
    args: {
      id,
      versioning: {
        type: "boolean",
        in: "body",
        required: true,
        description: "true zostawia kopię roboczą i historię. false zapisuje zmiany od razu, bez nowej wersji.",
        example: false,
      },
    },
  }),
  define({
    name: "download_structure",
    method: "GET",
    path: "/api/surveys/{id}/structure",
    group: "Ankiety",
    delivery: "json-file",
    summary: "Zwraca strukturę ankiety w formacie pliku webankieta.",
    note: "REST oddaje plik do pobrania. Narzędzie MCP zwraca ten sam obiekt JSON.",
    args: { id },
  }),
  define({
    name: "get_languages",
    method: "GET",
    path: "/api/surveys/{id}/languages",
    group: "Ankiety",
    summary: "Zwraca języki kopii roboczej i wszystkie frazy z tłumaczeniami.",
    args: { id },
  }),
  define({
    name: "update_languages",
    method: "PATCH",
    path: "/api/surveys/{id}/languages",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Zmienia włączone języki albo zapisuje ręczną poprawkę jednej frazy w kopii roboczej.",
    note: "Gdy podany jest key, zapisuje tłumaczenie tej frazy. W przeciwnym razie ustawia język źródłowy i listę języków. Respondenci zobaczą zmianę po publikacji.",
    args: {
      id,
      source: { type: "string", in: "body", description: "Język źródłowy, kod", example: "pl" },
      locales: { type: "array", in: "body", description: "Włączone kody języków", example: ["pl", "en"] },
      key: { type: "string", in: "body", description: "Klucz frazy przy ręcznej poprawce" },
      locale: { type: "string", in: "body", description: "Kod języka poprawianej frazy", example: "en" },
      text: { type: "string", in: "body", description: "Nowe tłumaczenie. Puste usuwa poprawkę." },
    },
  }),
  define({
    name: "translate_survey",
    method: "POST",
    path: "/api/surveys/{id}/languages/translate",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Tłumaczy AI brakujące i nieaktualne frazy jednego języka do kopii roboczej. Ręczne poprawki zostają.",
    args: {
      id,
      locale: { type: "string", in: "body", required: true, description: "Kod języka", example: "en" },
    },
  }),
  define({
    name: "export_translations",
    method: "GET",
    path: "/api/surveys/{id}/languages/export",
    mcp: false,
    group: "Ankiety",
    summary: "Pobiera frazy i tłumaczenia kopii roboczej jako CSV.",
    args: { id },
  }),
  define({
    name: "import_translations",
    method: "POST",
    path: "/api/surveys/{id}/languages/import",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Wgrywa tłumaczenia z CSV do kopii roboczej. Puste komórki nie kasują istniejących tekstów.",
    args: {
      id,
      csv: { type: "string", in: "body", required: true, description: "Treść pliku CSV" },
    },
  }),
  define({
    name: "list_revisions",
    method: "GET",
    path: "/api/surveys/{id}/revisions",
    group: "Ankiety",
    summary: "Lista zapisanych wersji ankiety.",
    args: { id },
  }),
  define({
    name: "save_revision",
    method: "POST",
    path: "/api/surveys/{id}/revisions",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Zapisuje punkt kontrolny kopii roboczej.",
    args: { id },
  }),
  define({
    name: "restore_revision",
    method: "POST",
    path: "/api/surveys/{id}/revisions/{revisionId}",
    auth: "write",
    mutates: true,
    group: "Ankiety",
    summary: "Wczytuje wersję jako kopię roboczą albo publikuje ją.",
    args: {
      id,
      revisionId,
      target: { type: "string", in: "body", required: true, enum: ["draft", "live"], description: "draft albo live", example: "draft" },
    },
  }),
  define({
    name: "create_collector",
    method: "POST",
    path: "/api/surveys/{id}/collectors",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Dodaje kolektor: link, e-mail, osadzenie albo widget.",
    args: {
      id,
      type: { type: "string", in: "body", required: true, enum: ["link", "email", "embed", "widget"], description: "Rodzaj", example: "link" },
    },
  }),
  define({
    name: "update_collector",
    method: "PATCH",
    path: "/api/surveys/{id}/collectors/{collectorId}",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Zmienia nazwę, stan, hasło, limit, datę końca, adres subdomeny kolektora linków i ustawienia widgetu. Temat i zwykły tekst zaproszenia zapisują się jako szkic, bez publikacji.",
    args: {
      id,
      collectorId,
      name: { type: "string", in: "body", description: "Nazwa" },
      subdomain: { type: "string", in: "body", description: "Adres kolektora linków w domenie insightomat.com, bez końcówki. Puste zdejmuje adres. Od 3 do 32 znaków: małe litery, cyfry i myślnik.", example: "opinia" },
      status: { type: "string", in: "body", enum: ["active", "closed"], description: "Stan" },
      password: { type: "string", in: "body", description: "Hasło dostępu. Puste zdejmuje hasło." },
      responseLimit: { type: "any", in: "body", description: "Limit odpowiedzi. Puste zdejmuje limit." },
      closeAt: { type: "string", in: "body", description: "Data zakończenia ISO. Puste zdejmuje datę." },
      emailSubject: { type: "string", in: "body", description: "Temat szkicu. Nie zmienia wersji wysyłanej." },
      emailBody: { type: "string", in: "body", description: "Zwykły tekst szkicu. Zastępuje HTML szkicu prostym listem. Nie zmienia wersji wysyłanej." },
      widget: {
        type: "object",
        in: "body",
        description: "Ustawienia widgetu. text (do 2000 znaków), button (do 40), width (280–960), height (320–900), position (bottom-right, bottom-left, top-right, top-left, center), openMode (overlay albo window), trigger (manual, delay, scroll, click, page), delay (0–3600 sekund), scroll (1–100 przy procentach, 1–20000 przy px), scrollUnit (percent albo px), selector (selektor CSS przy kliknięciu), page (fragment adresu), frequency (always, session, once).",
        example: {
          text: "Masz chwilę?",
          button: "Rozpocznij",
          width: 400,
          height: 640,
          position: "bottom-right",
          openMode: "overlay",
          trigger: "delay",
          delay: 5,
          scroll: 50,
          scrollUnit: "percent",
          selector: "#opinia",
          page: "/cennik",
          frequency: "session",
        },
      },
    },
  }),
  define({
    name: "save_mailing_draft",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/mailing/draft",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Zapisuje temat i HTML szkicu mailingu. Nie publikuje i nie zmienia wysyłki.",
    args: {
      id,
      collectorId,
      subject: { type: "string", in: "body", required: true, description: "Temat szkicu", example: "Zaproszenie: {{ankieta}}" },
      html: { type: "string", in: "body", required: true, description: "HTML szkicu. Zostaw {{ankieta}} i {{link}}.", example: "<p><a href=\"{{link}}\">Wypełnij ankietę</a></p>" },
      design: { type: "object", in: "body", description: "Projekt edytora wizualnego. Pusty usuwa zapisany układ." },
    },
  }),
  define({
    name: "revise_mailing_draft",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/mailing/revise",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Zmienia szkic mailingu według polecenia. Sam wczytuje aktualny HTML. Nie publikuje i nie wysyła.",
    args: {
      id,
      collectorId,
      instruction: { type: "string", in: "body", required: true, description: "Co zmienić w szkicu", example: "Pogrub przycisk i zmień nagłówek na Zapraszamy" },
    },
  }),
  define({
    name: "mailing_from_image",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/mailing/image",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Tworzy szkic mailingu ze zrzutu ekranu. Nie publikuje i nie wysyła.",
    args: {
      id,
      collectorId,
      image: { type: "string", in: "body", required: true, description: "Obraz PNG, JPEG albo WebP w base64, bez prefiksu data:. Najwyżej 4 MB." },
    },
  }),
  define({
    name: "publish_mailing",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/mailing/publish",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Publikuje szkic mailingu. Wysyłka od tej chwili używa tej wersji. Tylko na wyraźną prośbę.",
    args: { id, collectorId },
  }),
  define({
    name: "discard_mailing_draft",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/mailing/discard",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Przywraca szkic do wersji, która jest wysyłana.",
    args: { id, collectorId },
  }),
  define({
    name: "delete_collector",
    method: "DELETE",
    path: "/api/surveys/{id}/collectors/{collectorId}",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Usuwa kolektor bez odpowiedzi.",
    args: { id, collectorId },
  }),
  define({
    name: "add_recipients",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/recipients",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Dodaje adresy do kolektora e-mail i zakłada kontakty zespołu bez nadpisywania atrybutów.",
    args: {
      id,
      collectorId,
      emails: { type: "string", in: "body", required: true, description: "Adresy rozdzielone spacją, przecinkiem albo średnikiem", example: "anna@firma.pl, jan@firma.pl" },
    },
  }),
  define({
    name: "list_recipients",
    method: "GET",
    path: "/api/surveys/{id}/collectors/{collectorId}/recipients",
    group: "Zbieranie",
    summary: "Zwraca stronę odbiorców kolektora e-mail. Szukanie i liczenie dzieją się w bazie.",
    note: "Link z tokenem widzą właściciel i edytor. Kursor after pochodzi z nextCursor poprzedniej strony.",
    args: {
      id,
      collectorId,
      q: { type: "string", in: "query", description: "Fragment e-maila od początku albo dokładna wartość atrybutu", example: "anna@" },
      status: { type: "string", in: "query", enum: ["pending", "sent", "opened", "completed", "not_completed"], description: "Status odbiorcy. not_completed to oczekujący, wysłani i ci, którzy otworzyli." },
      attribute: { type: "string", in: "query", description: "Nazwa atrybutu do dokładnego filtra", example: "miasto" },
      value: { type: "string", in: "query", description: "Wartość atrybutu. Wymagana razem z attribute.", example: "Warszawa" },
      after: { type: "string", in: "query", description: "Kursor nextCursor z poprzedniej strony" },
      limit: { type: "number", in: "query", description: "Wielkość strony, od 1 do 100. Domyślnie 50.", example: 50 },
    },
  }),
  define({
    name: "preview_recipient_import",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/recipients/import/preview",
    auth: "write",
    mutates: false,
    group: "Zbieranie",
    summary: "Sprawdza plik CSV, XLS albo XLSX bez zapisu. Pierwsza kolumna to e-mail, pierwsza linia to nazwy atrybutów.",
    args: {
      id,
      collectorId,
      filename: { type: "string", in: "body", description: "Nazwa pliku z rozszerzeniem csv, xls albo xlsx", example: "kontakty.csv" },
      contentBase64: { type: "string", in: "body", description: "Zawartość pliku w base64, bez prefiksu data:. Najwyżej 100 MB, 60 atrybutów i 100 000 wierszy." },
      csv: { type: "string", in: "body", description: "Treść CSV zamiast pliku. Najwyżej 100 MB, 60 atrybutów i 100 000 wierszy.", example: "email;imie;miasto\nanna@firma.pl;Anna;Warszawa" },
    },
  }),
  define({
    name: "import_recipients",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/recipients/import",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Importuje kontakty zespołu i dopisuje je do kolektora e-mail. Nie resetuje statusu zaproszenia.",
    args: {
      id,
      collectorId,
      filename: { type: "string", in: "body", description: "Nazwa pliku z rozszerzeniem csv, xls albo xlsx", example: "kontakty.csv" },
      contentBase64: { type: "string", in: "body", description: "Zawartość pliku w base64, bez prefiksu data:. Najwyżej 100 MB, 60 atrybutów i 100 000 wierszy." },
      csv: { type: "string", in: "body", description: "Treść CSV zamiast pliku. Najwyżej 100 MB, 60 atrybutów i 100 000 wierszy.", example: "email;imie;miasto\nanna@firma.pl;Anna;Warszawa" },
      duplicates: { type: "string", in: "body", required: true, enum: ["skip", "update"], description: "skip zostawia dotychczasowe atrybuty. update nadpisuje kolumny z pliku.", example: "update" },
    },
  }),
  define({
    name: "send_invitations",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/send",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Wysyła oczekujące zaproszenia. Bez adresu najwyżej 200. Z email jeden wskazany adres, z single jedną następną.",
    note: "W treści działają {{ankieta}}, {{link}} i atrybuty kontaktu. Wysyłana jest opublikowana wersja mailingu.",
    args: {
      id,
      collectorId,
      email: { type: "string", in: "body", description: "Jeden adres z listy oczekujących. Puste wysyła paczkę.", example: "anna@firma.pl" },
      single: { type: "boolean", in: "body", description: "Gdy true i brak email, wysyła tylko jedną następną oczekującą wiadomość." },
    },
  }),
  define({
    name: "send_mailing_test",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/send/test",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Wysyła opublikowany mailing na podany adres. Domyślnie jest to e-mail zalogowanego konta. Nie zmienia statusu odbiorców.",
    args: {
      id,
      collectorId,
      email: { type: "string", in: "body", description: "Adres testu. Puste oznacza e-mail zalogowanego konta.", example: "anna@firma.pl" },
    },
  }),
  define({
    name: "send_reminders",
    method: "POST",
    path: "/api/surveys/{id}/collectors/{collectorId}/reminders",
    auth: "write",
    mutates: true,
    group: "Zbieranie",
    summary: "Wysyła przypomnienia osobom już zaproszonym, które nie wypełniły ankiety. Bez adresu najwyżej 200, z email tylko jedną osobę.",
    args: {
      id,
      collectorId,
      email: { type: "string", in: "body", description: "Jeden adres osoby już zaproszonej, która nie wypełniła. Puste wysyła paczkę.", example: "anna@firma.pl" },
    },
  }),
  define({
    name: "list_attribute_keys",
    method: "GET",
    path: "/api/contacts/attributes",
    group: "Zbieranie",
    summary: "Zwraca nazwy atrybutów kontaktów zespołu, używane jako znaczniki {{klucz}}.",
    args: {},
  }),
  define({
    name: "get_results",
    method: "GET",
    path: "/api/surveys/{id}/results",
    group: "Wyniki",
    summary: "Zwraca podsumowanie i ostatnie odpowiedzi.",
    args: {
      id,
      collector: { type: "string", in: "query", description: "Id kolektora" },
      from: { type: "string", in: "query", description: "Data od, RRRR-MM-DD", example: "2026-01-01" },
      to: { type: "string", in: "query", description: "Data do, RRRR-MM-DD", example: "2026-12-31" },
    },
  }),
  define({
    name: "export_results",
    method: "GET",
    path: "/api/surveys/{id}/export",
    mcp: false,
    delivery: "export",
    group: "Wyniki",
    summary: "Pobiera odpowiedzi jako CSV albo XLSX.",
    note: "Tylko REST. Ten sam zakres danych w JSON daje get_results.",
    args: {
      id,
      format: { type: "string", in: "query", enum: ["csv", "xlsx"], description: "Format pliku", example: "csv" },
      collector: { type: "string", in: "query", description: "Id kolektora" },
      from: { type: "string", in: "query", description: "Data od, RRRR-MM-DD" },
      to: { type: "string", in: "query", description: "Data do, RRRR-MM-DD" },
    },
  }),
  define({
    name: "get_response_media",
    method: "GET",
    path: "/api/surveys/{id}/media",
    mcp: false,
    delivery: "media",
    group: "Wyniki",
    summary: "Zwraca nagranie albo plik z odpowiedzi. Klucz musi należeć do tej ankiety.",
    note: "Tylko REST. Odtwarzacz i pobieranie w wynikach używają tego adresu.",
    args: {
      id,
      key: { type: "string", in: "query", required: true, description: "Klucz nagrania z odpowiedzi" },
    },
  }),
  define({
    name: "summarize_results",
    method: "POST",
    path: "/api/surveys/{id}/ai/summary",
    auth: "write",
    mutates: true,
    group: "Wyniki",
    summary: "Tworzy podsumowanie AI i zapisuje je przy ankiecie.",
    args: { id },
  }),
  define({
    name: "improve_question",
    method: "POST",
    path: "/api/surveys/{id}/ai/question",
    auth: "write",
    group: "Ankiety",
    summary: "Proponuje lepszą treść jednego pytania. Nie zapisuje zmiany.",
    args: {
      id,
      question: { type: "object", in: "body", required: true, description: "Obiekt pytania z id", example: { id: "q1" } },
    },
  }),
  define({
    name: "theme_from_logo",
    method: "POST",
    path: "/api/surveys/{id}/ai/theme",
    auth: "write",
    group: "Ankiety",
    summary: "Dobiera kolory motywu na podstawie logo z kopii roboczej. Nie zapisuje zmiany.",
    args: { id },
  }),
];

export const RESPONDENT_OPERATIONS = [
  define({
    name: "unlock_collector",
    method: "POST",
    path: "/api/public/{slug}/unlock",
    auth: "public",
    mcp: false,
    group: "Respondent",
    summary: "Sprawdza hasło kolektora i ustawia ciasteczko odblokowania.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      password: { type: "string", in: "body", required: true, description: "Hasło kolektora" },
    },
  }),
  define({
    name: "mark_invitation_opened",
    method: "POST",
    path: "/api/public/{slug}/open",
    auth: "public",
    mcp: false,
    group: "Respondent",
    summary: "Oznacza zaproszenie e-mail jako otwarte.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      token: { type: "string", in: "body", required: true, description: "Token odbiorcy" },
    },
  }),
  define({
    name: "submit_response",
    method: "POST",
    path: "/api/public/{slug}/respond",
    auth: "public",
    mcp: false,
    mutates: true,
    group: "Respondent",
    summary: "Zapisuje odpowiedzi. Hasło kolektora bierze z ciasteczka odblokowania.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      answers: { type: "object", in: "body", description: "Odpowiedzi według id pytań" },
      recipientToken: { type: "string", in: "body", description: "Token odbiorcy z linku" },
      pathTrace: { type: "array", in: "body", description: "Ścieżka przejścia", from: "path" },
      startedAt: { type: "string", in: "body", description: "Czas rozpoczęcia" },
      params: { type: "object", in: "body", description: "Parametry z adresu" },
    },
  }),
  define({
    name: "upload_media",
    method: "POST",
    path: "/api/public/{slug}/media",
    auth: "public",
    mcp: false,
    mutates: true,
    body: "form",
    group: "Respondent",
    summary: "Przyjmuje nagranie audio albo wideo i zapisuje je w magazynie. Hasło kolektora bierze z ciasteczka odblokowania.",
    note: "Treść to multipart/form-data.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      file: { type: "string", format: "binary", in: "body", required: true, description: "Plik nagrania" },
      questionId: { type: "string", in: "body", required: true, description: "Id pytania audio albo video" },
      durationMs: { type: "number", in: "body", required: true, description: "Długość nagrania w milisekundach" },
      recipientToken: { type: "string", in: "body", description: "Token odbiorcy z linku" },
      locale: { type: "string", in: "body", description: "Język respondenta" },
    },
  }),
  define({
    name: "upload_file",
    method: "POST",
    path: "/api/public/{slug}/files",
    auth: "public",
    mcp: false,
    mutates: true,
    body: "form",
    group: "Respondent",
    summary: "Przyjmuje plik odpowiedzi i zapisuje go w magazynie. Hasło kolektora bierze z ciasteczka odblokowania.",
    note: "Treść to multipart/form-data. Rozszerzenie, rozmiar i liczba plików biorą się z pytania.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      file: { type: "string", format: "binary", in: "body", required: true, description: "Wysyłany plik" },
      questionId: { type: "string", in: "body", required: true, description: "Id pytania typu file" },
      recipientToken: { type: "string", in: "body", description: "Token odbiorcy z linku" },
      locale: { type: "string", in: "body", description: "Język respondenta" },
    },
  }),
  define({
    name: "probe_answer",
    method: "POST",
    path: "/api/public/{slug}/probe",
    auth: "public",
    mcp: false,
    group: "Respondent",
    summary: "Dopytuje lakoniczną odpowiedź albo podsumowuje rozmowę. Prompt bierze z opublikowanej ankiety. Hasło kolektora bierze z ciasteczka odblokowania.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora" },
      questionId: { type: "string", in: "body", required: true, description: "Id pytania typu probe" },
      turns: { type: "array", in: "body", required: true, description: "Dotychczasowa rozmowa, ostatnia tura należy do respondenta" },
      answers: { type: "object", in: "body", description: "Pozostałe odpowiedzi jako kontekst" },
      recipientToken: { type: "string", in: "body", description: "Token odbiorcy z linku" },
      locale: { type: "string", in: "body", description: "Język respondenta" },
    },
  }),
  define({
    name: "widget_script",
    method: "GET",
    path: "/w/{slug}",
    auth: "public",
    mcp: false,
    delivery: "script",
    group: "Respondent",
    summary: "Zwraca skrypt widgetu osadzanego na stronie. Bez hasła i innych sekretów.",
    args: {
      slug: { type: "string", in: "path", required: true, description: "Slug kolektora widgetu" },
    },
  }),
];

export const OPERATIONS = [...ACCOUNT_OPERATIONS, ...RESPONDENT_OPERATIONS];

const byName = new Map(OPERATIONS.map((operation) => [operation.name, operation]));

export function operationByName(name) {
  return byName.get(name) || null;
}

export function operationsByGroup() {
  const groups = new Map();
  for (const operation of OPERATIONS) {
    if (!groups.has(operation.group)) groups.set(operation.group, []);
    groups.get(operation.group).push(operation);
  }
  return [...groups.keys()].map((name) => ({ name, text: GROUP_TEXT[name] || "", operations: groups.get(name) }));
}

export function exampleBody(operation) {
  if (operation.body === "raw") {
    const body = {};
    for (const [key, spec] of Object.entries(operation.args || {})) {
      if (spec.example !== undefined) body[key] = spec.example;
      else if (spec.required) body[key] = spec.type === "number" ? 1 : spec.type === "array" ? [] : spec.type === "object" ? {} : "";
    }
    return Object.keys(body).length ? body : null;
  }
  const body = {};
  if (operation.action) body.action = operation.action;
  for (const [key, spec] of Object.entries(operation.args || {})) {
    if ((spec.in || "body") !== "body") continue;
    if (spec.example !== undefined) body[key] = spec.example;
    else if (spec.required) body[key] = spec.enum ? spec.enum[0] : spec.type === "number" ? 1 : spec.type === "array" ? [] : spec.type === "object" ? {} : "";
  }
  return Object.keys(body).length ? body : null;
}

export function examplePath(operation) {
  return operation.path
    .replaceAll("{id}", "SURVEY_ID")
    .replaceAll("{collectorId}", "COLLECTOR_ID")
    .replaceAll("{revisionId}", "REVISION_ID")
    .replaceAll("{slug}", "SLUG");
}

export function exampleUrl(operation, base) {
  const params = new URLSearchParams();
  for (const [key, spec] of Object.entries(operation.args || {})) {
    if (spec.in === "query" && spec.example !== undefined) params.set(key, String(spec.example));
  }
  const query = params.toString();
  return `${base}${examplePath(operation)}${query ? `?${query}` : ""}`;
}

export function curlExample(operation, base) {
  const lines = [`curl -s -X ${operation.method}`];
  if (operation.auth !== "public") lines.push('  -H "Authorization: Bearer ak_…"');
  const body = exampleBody(operation);
  if (body) {
    lines.push('  -H "Content-Type: application/json"');
    lines.push(`  -d '${JSON.stringify(body)}'`);
  }
  lines.push(`  "${exampleUrl(operation, base)}"`);
  return lines.join(" \\\n");
}
