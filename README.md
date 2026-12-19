# Formula 1 in motion

Interaktywna strona (po angielsku) o dynamice Formuły 1. Fikcyjny bolid przejeżdża w 3D (Three.js) fikcyjny nocny tor
w czasie rzeczywistym, a kolejne rozdziały, przewijane ręcznie albo przyciskiem **Autopilot**, opowiadają o starcie,
prędkości, hamowaniu, zakrętach, napędzie, pit stopie i historii. Wszystkie liczby na telemetrii pochodzą z prostego
modelu fizyki zapisanego w tym samym pliku.

Opublikowana wersja: https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb

## Zawartość folderu

```
f1/
├─ index.html            cała strona: HTML + CSS + JS w jednym pliku, bez kroku budowania
├─ README.md             ten plik
└─ tests/                testy Playwright (opcjonalne, tylko do sprawdzania zmian)
   ├─ package.json       zależność: playwright; skróty npm run …
   ├─ _page.cjs          wspólne funkcje: ścieżka do index.html, uruchomienie przeglądarki
   ├─ layout.cjs         czy panele mieszczą się na ekranie i nie zachodzą na HUD (od 1200×610 do 3840×2160)
   ├─ interactions.cjs   klawiatura i mysz: autopilot, test refleksu, linki, komunikat o braku 3D
   ├─ model.cjs          czasy okrążeń, prędkość maks., przeciążenia, gdzie trafiają cięcia rozdziałów
   ├─ autopilot.cjs      pełny przejazd autopilota w czasie rzeczywistym (~2,5 min) z logiem
   └─ screenshots.cjs    zrzuty 3D każdego rozdziału do tests/out/ (np. 1440x900, 3840x2160)
```

Strona nie ma żadnego procesu budowania: plik `index.html` **jest** źródłem. Edytujesz go i odświeżasz przeglądarkę.

## Uruchamianie

- Najprościej: otwórz `index.html` dwuklikiem w Chrome, Edge lub Firefoksie.
- Potrzebny jest internet. Three.js 0.170 ładuje się z `cdn.jsdelivr.net` (przez `importmap`), a fonty Barlow
  i Barlow Condensed z Google Fonts. Bez sieci strona przełącza się na tryb 2D: telemetria działa, scena 3D nie.
- Jeśli przeglądarka blokuje moduły z `file://`, uruchom lokalny serwer w folderze, np. `npx serve .` albo
  `python -m http.server`, i wejdź na `http://localhost:…`.

## Budowa `index.html`

Plik ma 4 bloki, w tej kolejności:

| Linie (ok.) | Blok | Co zawiera |
|---|---|---|
| 11–184 | `<style>` | cały CSS (patrz „Style i skalowanie”) |
| 185 | `<script type="importmap">` | adresy Three.js i dodatków (`three/addons/`) |
| 193–398 | HTML | pasek górny, 10 sekcji rozdziałów w `<main>`, HUD, toast, nakładka cięcia |
| 400–1120 | `<script>` (zwykły) | tor, fizyka, symulacja okrążenia, HUD, przewijanie, autopilot, gra, dźwięk, pętla klatek |
| 1122–1912 | `<script type="module">` | scena 3D: tor, bolid, efekty, pit stop, kamery, post-processing |

Oba skrypty komunikują się przez globalny obiekt **`window.F1`**. Zwykły skrypt prowadzi symulację i w każdej klatce
woła `F1.render(dt, t)`, które ustawia moduł 3D. Jeśli 3D się nie załaduje, strona działa dalej w 2D (`F1.no3d`).

### Rozdziały (HTML)

Każdy rozdział to `<section class="ch" …>` wewnątrz `<main>`. Atrybuty sterują zachowaniem:

| Atrybut | Znaczenie |
|---|---|
| `id` | nazwa techniczna (`start`, `launch`, `straight`, `braking`, `corners`, `power`, `pit`, `eras`, `reflex`, `finish`) |
| `data-name` | etykieta w menu u góry (generowanym automatycznie) |
| `data-side="l"` / `"r"` | po której stronie jest panel; kamera przesuwa bolid na drugą stronę |
| `data-dwell="11"` | ile sekund autopilot zatrzymuje się na rozdziale |
| `data-event="straight"` / `"brake"` / `"corner"` | „cięcie jak w transmisji”: po wejściu na rozdział symulacja przewija się do tego momentu okrążenia |
| `class="ch wide"` | szeroki panel (Eras); HUD się wtedy chowa |

Kolejność sekcji = kolejność kamer w funkcji `pose(k, …)` w module 3D (`case 0` … `case 8`, a dla Finish domyślna
kamera krążąca wokół bolidu). **Dodając lub przestawiając rozdział, dopisz/przestaw też jego `case` w `pose()`.**

### Zwykły skrypt (logika)

Sekcje są oznaczone komentarzami `/* ---------- nazwa ---------- */`:

- **circuit**: tor budowany „żółwiem” (proste + łuki), domykany automatycznie, wygładzany; obliczana krzywizna.
- **racing line**: linia jazdy jako „gumka” naciągnięta w granicach toru (±5,2 m).
- **physics**: model punktu materialnego. Stałe w `PH`:
  - masa 850 kg;
  - `CdA` 1,32 (opór) i `ClA` 3,9 (docisk);
  - przyczepność `mu` 1,62;
  - moc 760 kW.

  Do tego obwiednia prędkości z hamowaniem liczonym wstecz, 8 biegów (`GV`), temperatury tarcz, ERS, aktywna
  aerodynamika (Straight/Corner Mode) i losowa zmiana przyczepności sektorów co okrążenie. Krok symulacji to
  `simStep(h)`.
- **look-ahead**:
  - `predict()` przewiduje, kiedy nastąpi zdarzenie;
  - `STR` wyznacza początek najdłuższej prostej, `BRKZ` duże hamowania, a `CORZ` najmocniejszy zakręt na pełnym gazie;
  - `warp()` przewija symulację tak, by zdarzenie wypadło 1–2 s po cięciu.
- **launch chart**: wykres 0–300 km/h z tego samego modelu.
- **eras**: tablica `ERAS` (rok, opis, moc). Tu dopisuje się kolejne epoki.
- **HUD**: prędkość, bieg, diody, G-metr, pedały, minimapa, czasy sektorów, panele „Live from the car”.
- **start lights**: sekwencja świateł startowych.
- **scroll → chapter position**:
  - `measure()` liczy kotwice rozdziałów;
  - `view.p` to ciągły numer rozdziału, który czyta kamera;
  - `uiScale()` ustawia skalę interfejsu (patrz niżej).
- **autopilot**: obiekt `AP` z trybami `launch` (czeka na zgaśnięcie świateł), `dwell`, `glide`
  (płynny przejazd, easing) i `relaunch`. Kółko myszy, strzałki lub klik w pasek przewijania oddają sterowanie,
  a klawisz **A** włącza i wyłącza autopilota.
- **reaction game**: test refleksu; najlepszy wynik zapisuje się w `localStorage`.
- **engine sound**: syntezowany dźwięk silnika z WebAudio, domyślnie wyłączony.
- **main loop**: `requestAnimationFrame`, które wywołuje symulację, HUD, autopilota i `F1.render`.

### Moduł 3D

- **Materiały i tekstury** są rysowane na `<canvas>`. Strona nie używa żadnych plików graficznych.
- **Tor**: geometrie „wstęg” wzdłuż linii środkowej (asfalt, tarki, pobocza, bariery). Do tego maszty z
  reflektorami, brama startowa, tablice hamowania, trybuna z kibicami, garaże i miasto w tle.
- **Bolid**: zbudowany z przekrojów (`loft`).
  - Skrzydła to profile NACA, opony z kolorem mieszanki, tarcze żarzą się według modelu temperatur.
  - Ruchome klapy pokazują Straight/Corner Mode.
  - Tryb rentgenowski z wnętrzem napędu działa w rozdziale Power.
- **Efekty**: linie opływu powietrza (Corners), smugi prędkości, iskry spod podłogi, świetlny ślad linii jazdy (Eras).
- **Pit stop**: pętla 8,2 s z ekipą mechaników.
- **Kamera**:
  - `pose(k)` zwraca pozycję kamery dla rozdziału `k`;
  - między rozdziałami kamera płynnie interpoluje;
  - `setViewOffset` odsuwa bolid od panelu (`o.sh` poziomo, `o.sv` pionowo);
  - `fitEras()` dopasowuje widok toru z góry do miejsca obok szerokiego panelu.
- **Post-processing**: bloom (`UnrealBloomPass`).
- **Wydajność**:
  - bufor 3D ma budżet ~5 mln pikseli (`targetPR`);
  - `perfWatch()` obniża rozdzielczość 3D, jeśli płynność przez ~4 s spada poniżej 40 kl./s.

## Style i skalowanie

- **Zmienne kolorów** są w `:root`: `--bg`, `--ink`, `--red`, `--panel`, `--line`, kolory czasów (fiolet, zieleń, żółć).
- **Skala `--s`**: wszystkie wymiary w CSS mają postać `calc(Npx*var(--s))`.
  - `uiScale()` ustawia `--s` = 1 do rozmiaru 1920×1080, a powyżej rośnie proporcjonalnie, maksymalnie do 2.
    Dlatego 1440p przy 100% dostaje skalę 1,33, a 4K przy 100% skalę 2.
  - Każda strona wygląda więc jak układ Full HD.
  - **Dopisując nowy wymiar w px, zapisz go jako `calc(Npx*var(--s))`**, inaczej nie będzie się skalował na
    dużych monitorach.
- **Progi dla niskich okien** (np. ramka podglądu na laptopie):
  - `@media (max-height:900px)`, `(max-height:760px)` i `(max-height:720px)` zmniejszają panele, wykres i HUD;
  - przy ≤720 px tabela okrążeń pokazuje tylko 3 wiersze.
- **`body.cutaway`** chowa HUD w rozdziałach Eras i Finish.

## Typowe zmiany

| Chcę… | Gdzie |
|---|---|
| zmienić tekst rozdziału | HTML w odpowiedniej `<section id="…">` |
| dodać epokę do historii | tablica `ERAS` (zwykły skrypt) |
| zmienić czas postoju autopilota | atrybut `data-dwell` sekcji |
| zmienić osiągi bolidu | obiekt `PH`; potem uruchom `tests/model.cjs` i popraw liczby w tekstach |
| zmienić kadr kamery rozdziału | `pose()` → odpowiedni `case` (moduł 3D) |
| zmienić kolory | zmienne w `:root` oraz materiały `M` w module 3D |
| dodać rozdział | nowa `<section>` + `case` w `pose()` (+ ewentualnie `data-event`) |

## Testy (opcjonalnie)

Wymagany Node.js 18+. W folderze `tests`:

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
npm test
```

`npm test` uruchamia `layout`, `interactions` i `model`, co trwa około minuty. Osobno możesz uruchomić:

```bash
node autopilot.cjs 1440x900
```

```bash
node screenshots.cjs 1920x1080
```

`screenshots.cjs` przyjmuje też gęstość pikseli, np. `node screenshots.cjs 2560x1440 1.5`, co symuluje 4K przy 150%.
Zrzuty trafiają do `tests/out/`. Testy 3D korzystają z programowego renderera (SwiftShader), więc są wolne, a symulacja
idzie w nich w zwolnionym tempie. To normalne i nie świadczy o wydajności strony na prawdziwej karcie graficznej.

Przydatne uchwyty w konsoli przeglądarki (F12):

| Wywołanie | Co robi |
|---|---|
| `F1.car` | stan bolidu |
| `F1.simStep(0.02)` | krok symulacji |
| `F1.warp('brake')` | cięcie do najbliższego dużego hamowania |
| `F1.restart()` | ponowny start ze świateł |
| `F1.view` | pozycja przewijania |
| `F1.longStraight`, `F1.bigStops`, `F1.hardCorner` | cele cięć rozdziałów |

## Publikacja jako artefakt Claude

Strona spełnia zasady artefaktów: biblioteki tylko z dozwolonego CDN, meta `claude:search` w `<head>`, linki
otwierane w nowej karcie, `localStorage` w `try/catch`. Po edycji wystarczy poprosić Claude o ponowną publikację pliku
`index.html` do tego samego artefaktu. Jeśli zmienisz treść strony, zaktualizuj też opis w `<meta name="claude:search">`.
