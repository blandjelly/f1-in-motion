# Testy

Testy otwierają zbudowany `dist/index.html` w Chromium (Playwright). Za pierwszym razem pobierz przeglądarkę:

```powershell
npx playwright install chromium
```

```powershell
npm test
```

`npm test` buduje stronę i uruchamia `layout`, `interactions` i `model`. Pojedyncze skrypty można też wywołać
bezpośrednio, np. `node tests/screenshots.cjs 2560x1440 1.5` (4K przy 150%). Aby przetestować wersję z `src/`, uruchom
`npm run dev` i ustaw zmienną `F1_PAGE`:

```powershell
$env:F1_PAGE = "http://localhost:8080/"; node tests/interactions.cjs
```

Testy 3D korzystają z programowego renderera (SwiftShader), więc są wolne, a symulacja idzie w nich w zwolnionym
tempie. To normalne i nie świadczy o wydajności strony na prawdziwej karcie graficznej.

| Plik | Co sprawdza |
|---|---|
| `tests/layout.cjs` | czy panele mieszczą się na ekranie i nie zachodzą na HUD (od 1200×610 do 3840×2160) |
| `tests/interactions.cjs` | klawiatura i mysz: autopilot, test refleksu, linki, komunikat o braku 3D |
| `tests/model.cjs` | czasy okrążeń, prędkość maks., przeciążenia, gdzie trafiają cięcia rozdziałów |
| `tests/autopilot.cjs` | pełny przejazd autopilota w czasie rzeczywistym z logiem |
| `tests/screenshots.cjs` | zrzuty 3D każdego rozdziału do `tests/out/` |
| `tests/_page.cjs` | wspólne funkcje: adres strony (`F1_PAGE`), uruchomienie przeglądarki 2D/3D |

Testy niczego nie porównują automatycznie z wzorcem (poza kodem wyjścia `layout`): wypisują wyniki, które trzeba
przeczytać. Czasy okrążeń różnią się między uruchomieniami o ułamki sekundy, bo przyczepność sektorów jest losowana.

## Uchwyty w konsoli przeglądarki (F12)

| Wywołanie | Co robi |
|---|---|
| `F1.car` | stan bolidu |
| `F1.simStep(0.02)` | krok symulacji |
| `F1.warp('brake')` | cięcie do najbliższego dużego hamowania |
| `F1.restart()` | ponowny start ze świateł |
| `F1.view` | pozycja przewijania |
| `F1.longStraight`, `F1.bigStops`, `F1.hardCorner` | cele cięć rozdziałów |
