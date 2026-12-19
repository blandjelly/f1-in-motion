# CLAUDE.md

Strona „Formula 1 in motion”: przewijana strona o dynamice F1 z bolidem 3D (Three.js z CDN) i modelem fizyki.
Treść strony jest po angielsku, w odmianie brytyjskiej (tyres, metres, colour); dokumentacja i rozmowa
z użytkownikiem po polsku.

## Gdzie szukać

- [docs/ROZWOJ.md](docs/ROZWOJ.md): polecenia npm, struktura repo, tabela „Chcę… → gdzie”, publikacja artefaktu
- [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md): kolejność ładowania, obiekt `window.F1`, mapa modułów `sim/`, `ui/`, `scene/`, rozdziały, CSS
- [docs/TESTY.md](docs/TESTY.md): testy Playwright i uchwyty w konsoli

## Polecenia

- `npm run dev`: serwer `src/` na http://localhost:8080
- `npm test`: build + testy `layout`, `interactions`, `model` (~1 min); 3D (`npm run screenshots`) trwa kilka minut
- `npm run build`: `dist/index.html`, jeden samodzielny plik

## Zasady

- Edytuj tylko `src/`. `dist/` jest generowany i nie trafia do gita.
- Po zmianie kodu uruchom `npm test` i przeczytaj wyniki: poza `layout` testy nic nie porównują same.
- `src/js/ui/*` importują się w cyklu: na najwyższym poziomie modułu tylko `core`, `state`, `sim/`; reszta wewnątrz funkcji.
- Scena 3D (`src/js/scene/`) nie importuje logiki strony, czyta tylko `window.F1`. Strona musi działać bez 3D.
- Wartości zapisywane przez kilka modułów trzymaj w `state.js`, nie w eksportowanym `let`.
- Kolejność budowania w `scene/index.js` ustala sekwencję seedowanego `rnd()`: nowe losowe elementy dopisuj na końcu.
- Numer rozdziału (kolejność `<section>` w `<main>`) wiąże `pose()` w `scene/camera.js` i wagi `w(k)` w `scene/index.js`.
- Wymiary w CSS zawsze jako `calc(Npx*var(--s))`.
- Zmiana `PH` w `sim/physics.js` → `npm run test:model` i popraw liczby w tekstach rozdziałów.
- Zmiana treści strony → zaktualizuj `<meta name="claude:search">` w `src/index.html`.

## Publikacja

Artefakt: slug `GzZzfvutsFaM58Lerg1Dgb` (https://claude.ai/artifact/GzZzfvutsFaM58Lerg1Dgb). Publikuje się
`dist/index.html` po `npm run build`, tylko na prośbę użytkownika.

## Git

Repo: https://github.com/blandjelly/f1-in-motion. Oryginał jednoplikowy w tagu `v0-single-file`.
Pracujemy bezpośrednio na `main`, bez gałęzi i pull requestów. Commituj i pushuj tylko na prośbę użytkownika.
Autor commitów jest ustawiony lokalnie na adres noreply GitHuba.

## Plan rozwoju

1. Tryb „ultra” grafiki: lepszy model bolidu, bardziej zaawansowane oświetlenie i materiały.
