const { randomInt } = require("crypto");
const fs = require("fs");
const path = require("path");

const ROWS = Number(process.argv[2]) || 100_000;
const OUTPUT = path.resolve(process.argv[3] || path.join(__dirname, "..", "data", "kontakty-100k.csv"));

const IMIONA_K = ["Anna", "Maria", "Katarzyna", "Małgorzata", "Agnieszka", "Ewa", "Joanna", "Magdalena", "Monika", "Barbara", "Aleksandra", "Natalia", "Zofia", "Hanna", "Julia"];
const IMIONA_M = ["Piotr", "Krzysztof", "Andrzej", "Tomasz", "Paweł", "Michał", "Marcin", "Jakub", "Adam", "Łukasz", "Jan", "Marek", "Grzegorz", "Kamil", "Filip"];
const IMIONA_I = ["Alex", "Kim", "Niko", "Sasha", "Robin"];
const NAZWISKA = ["Nowak", "Kowalski", "Wiśniewski", "Wójcik", "Kowalczyk", "Kamiński", "Lewandowski", "Zieliński", "Szymański", "Woźniak", "Dąbrowski", "Kozłowski", "Jankowski", "Mazur", "Kwiatkowski"];
const MIASTA = ["Warszawa", "Kraków", "Wrocław", "Poznań", "Gdańsk", "Szczecin", "Łódź", "Lublin", "Bydgoszcz", "Białystok", "Katowice", "Gdynia", "Częstochowa", "Radom", "Toruń", "Kielce", "Rzeszów", "Olsztyn", "Opole", "Zielona Góra"];
const WOJEWODZTWA = ["dolnośląskie", "kujawsko-pomorskie", "lubelskie", "lubuskie", "łódzkie", "małopolskie", "mazowieckie", "opolskie", "podkarpackie", "podlaskie", "pomorskie", "śląskie", "świętokrzyskie", "warmińsko-mazurskie", "wielkopolskie", "zachodniopomorskie"];
const ULICE = ["Marszałkowska", "Długa", "Piotrkowska", "Floriańska", "Grunwaldzka", "Lipowa", "Kościuszki", "Mickiewicza", "Polna", "Leśna", "Kwiatowa", "Słoneczna", "Parkowa", "Warszawska", "Krakowska", "Gdańska", "Krótka", "Spacerowa", "Ogrodowa", "Kolejowa"];
const PLEC = ["kobieta", "mężczyzna", "inna"];
const WYKSZTALCENIE = ["podstawowe", "zawodowe", "średnie", "licencjat", "magister", "doktor"];
const ZAWODY = ["nauczyciel", "lekarz", "informatyk", "sprzedawca", "kierowca", "księgowa", "mechanik", "prawnik", "pielęgniarka", "student", "emeryt", "przedsiębiorca"];
const BRANZE = ["handel", "edukacja", "zdrowie", "IT", "finanse", "produkcja", "transport", "gastronomia", "budownictwo", "usługi"];
const STAN = ["kawaler", "panna", "żonaty", "zamężna", "związek", "rozwiedziony", "wdowiec"];
const SEGMENTY = ["nowy", "aktywny", "lojalny", "zagrożony", "nieaktywny", "VIP"];
const JEZYKI = ["pl", "en", "de", "uk", "cs"];
const ZRODLA = ["www", "kampania", "polecenie", "sklep", "telefon", "partner", "import"];
const STATUSY = ["aktywny", "nowy", "zawieszony", "premium", "test"];
const KONTAKT = ["email", "telefon", "sms", "brak"];
const PRODUKTY = ["ankieta", "panel", "raport", "szkolenie", "abonament", "wdrożenie"];
const KATEGORIE = ["B2B", "B2C", "badania", "HR", "CX", "edukacja"];
const SKLEPY = ["online", "galeria", "salon", "partner", "brak"];
const TAGI = ["promocja", "badanie", "event", "newsletter", "rekrutacja", "obsługa"];
const REGIONY = ["północ", "południe", "wschód", "zachód", "centrum"];
const POWIATY = ["m. st. Warszawa", "krakowski", "wrocławski", "poznański", "gdański", "łódzki", "lubelski", "toruński"];
const GMINY = ["Śródmieście", "Mokotów", "Jeżyce", "Wilda", "Wrzeszcz", "Oliwa", "Kazimierz", "Stare Miasto"];
const MIESZKANIA = ["własne", "wynajem", "rodzina", "służbowe"];
const AUTA = ["brak", "osobowe", "służbowe", "dwa"];
const ZWIERZETA = ["brak", "pies", "kot", "pies i kot", "inne"];
const HOBBY = ["sport", "książki", "podróże", "ogród", "gry", "muzyka", "gotowanie", "film"];
const FIRMY = ["Alfa", "Beta", "Gamma", "Delta", "Orion", "Nova", "Polar", "Most", "Las", "Fala"];
const STANOWISKA = ["specjalista", "kierownik", "dyrektor", "asystent", "analityk", "konsultant", "właściciel"];
const WALUTY = ["PLN", "EUR", "USD"];
const TAK_NIE = ["tak", "nie"];

function pick(list) {
  return list[randomInt(list.length)];
}

function pad(value, length) {
  return String(value).padStart(length, "0");
}

function dateBetween(fromYear, toYear) {
  const year = randomInt(fromYear, toYear + 1);
  const month = pad(randomInt(1, 13), 2);
  const day = pad(randomInt(1, 29), 2);
  return `${year}-${month}-${day}`;
}

function phone() {
  let digits = "5";
  for (let index = 0; index < 8; index += 1) digits += randomInt(10);
  return `+48${digits}`;
}

function postal() {
  return `${pad(randomInt(100), 2)}-${pad(randomInt(1000), 3)}`;
}

function nip() {
  let digits = "";
  for (let index = 0; index < 10; index += 1) digits += randomInt(10);
  return digits;
}

function slug(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/[^a-z]/g, "");
}

function csvCell(value) {
  const text = String(value ?? "");
  if (/[;"\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function person() {
  const plec = pick(PLEC);
  const imiona = plec === "kobieta" ? IMIONA_K : plec === "mężczyzna" ? IMIONA_M : IMIONA_I;
  const imie = pick(imiona);
  const nazwisko = pick(NAZWISKA);
  const miasto = pick(MIASTA);
  const wiek = randomInt(18, 86);
  const rok = 2026 - wiek;
  return {
    plec,
    wiek,
    imie,
    nazwisko,
    miasto,
    kod: postal(),
    ulica: pick(ULICE),
    numer_budynku: String(randomInt(1, 180)),
    numer_lokalu: randomInt(4) === 0 ? "" : String(randomInt(1, 80)),
    telefon: phone(),
    wojewodztwo: pick(WOJEWODZTWA),
    data_urodzenia: dateBetween(rok, rok),
    wyksztalcenie: pick(WYKSZTALCENIE),
    zawod: pick(ZAWODY),
    branza: pick(BRANZE),
    dochod: String(randomInt(3, 25) * 1000),
    stan_cywilny: pick(STAN),
    dzieci: String(randomInt(0, 5)),
    segment: pick(SEGMENTY),
    zgoda_marketing: pick(TAK_NIE),
    jezyk: pick(JEZYKI),
    kraj: "Polska",
    nip: nip(),
    firma: `${pick(FIRMY)} ${pick(["sp. z o.o.", "S.A.", "sp. j."])}`,
    stanowisko: pick(STANOWISKA),
    newsletter: pick(TAK_NIE),
    zrodlo: pick(ZRODLA),
    status_klienta: pick(STATUSY),
    punkty: String(randomInt(0, 5000)),
    ostatni_zakup: dateBetween(2023, 2026),
    wartosc_zakupow: String(randomInt(0, 20000)),
    waluta: pick(WALUTY),
    preferowany_kontakt: pick(KONTAKT),
    godzina_kontaktu: `${pad(randomInt(8, 19), 2)}:00`,
    produkt: pick(PRODUKTY),
    kategoria: pick(KATEGORIE),
    sklep: pick(SKLEPY),
    karta_lojalnosciowa: `K${pad(randomInt(1_000_000), 7)}`,
    data_rejestracji: dateBetween(2018, 2026),
    aktywny: pick(TAK_NIE),
    tag: pick(TAGI),
    notatka: pick(["", "oddzwonić", "wysłać raport", "VIP", "brak zgody", "ponowny kontakt"]),
    region: pick(REGIONY),
    powiat: pick(POWIATY),
    gmina: pick(GMINY),
    mieszkanie: pick(MIESZKANIA),
    wlasciciel: pick(TAK_NIE),
    auto: pick(AUTA),
    zwierze: pick(ZWIERZETA),
    hobby: pick(HOBBY),
  };
}

const FIELDS = [
  "plec", "wiek", "imie", "nazwisko", "miasto", "kod", "ulica", "numer_budynku", "numer_lokalu", "telefon",
  "wojewodztwo", "data_urodzenia", "wyksztalcenie", "zawod", "branza", "dochod", "stan_cywilny", "dzieci", "segment", "zgoda_marketing",
  "jezyk", "kraj", "nip", "firma", "stanowisko", "newsletter", "zrodlo", "status_klienta", "punkty", "ostatni_zakup",
  "wartosc_zakupow", "waluta", "preferowany_kontakt", "godzina_kontaktu", "produkt", "kategoria", "sklep", "karta_lojalnosciowa", "data_rejestracji", "aktywny",
  "tag", "notatka", "region", "powiat", "gmina", "mieszkanie", "wlasciciel", "auto", "zwierze", "hobby",
];

function emailFor(row, used) {
  const base = `${slug(row.imie)}.${slug(row.nazwisko)}`;
  let local = `${base}${randomInt(1000, 100000)}`;
  while (used.has(local)) local = `${base}${randomInt(1000, 1000000)}`;
  used.add(local);
  return `${local}@webankieta.pl`;
}

function writeFile() {
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  const stream = fs.createWriteStream(OUTPUT);
  const used = new Set();
  const header = ["email", ...FIELDS].map(csvCell).join(";");
  stream.write(`\uFEFF${header}\n`);
  const batch = [];
  for (let index = 0; index < ROWS; index += 1) {
    const row = person();
    const cells = [emailFor(row, used), ...FIELDS.map((field) => row[field])];
    batch.push(cells.map(csvCell).join(";"));
    if (batch.length === 2000) {
      stream.write(`${batch.join("\n")}\n`);
      batch.length = 0;
      if ((index + 1) % 20000 === 0) console.log(`Zapisano ${index + 1} wierszy`);
    }
  }
  if (batch.length) stream.write(`${batch.join("\n")}\n`);
  return new Promise((resolve, reject) => {
    stream.end(() => resolve(fs.statSync(OUTPUT).size));
    stream.on("error", reject);
  });
}

if (FIELDS.length !== 50) {
  console.error(`Oczekiwano 50 atrybutów, jest ${FIELDS.length}`);
  process.exit(1);
}

writeFile().then((bytes) => {
  const mb = (bytes / 1_000_000).toFixed(1);
  console.log(`Gotowe: ${OUTPUT}`);
  console.log(`${ROWS} adresów, ${FIELDS.length} atrybutów, ${mb} MB`);
}).catch((error) => {
  console.error(error);
  process.exit(1);
});
