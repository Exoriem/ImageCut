# ImageCut

Szybki edytor obrazów dla Windows z warstwami. Autor: [Exoriem](https://github.com/Exoriem).

## Uruchomienie

- Gotowa aplikacja: `dist\ImageCut-win32-x64\ImageCut.exe`. Cały folder można przenieść w dowolne miejsce.
- Wersja deweloperska: `npm start`
- Budowanie .exe: `npm run build` (ikona: `npm run icon`)

## Funkcje

- **Warstwy**: krycie, 16 trybów mieszania, blokada, ukrywanie, przeciąganie, scalanie, duplikowanie, warstwa przez kopiowanie lub wycięcie, przekształcanie (skala i obrót)
- **Narzędzia**: przesuwanie, zaznaczenie prostokątne, eliptyczne, lasso, różdżka (tolerancja, ciągły, wszystkie warstwy), kadrowanie, kroplomierz, pędzel, gumka, stempel, wiadro, gradient, tekst (edytowalny), kształty i strzałki, rączka, lupa
- **Zaznaczenie**: dodawanie, odejmowanie i część wspólna (Shift/Alt), odwracanie, wtapianie, rozszerzanie i zwężanie, zaznaczanie zawartości warstwy
- **Korekty**: Camera Raw (balans bieli, ekspozycja, kontrast, światła, cienie, biele, czernie, tekstura, przejrzystość, usuwanie zamglenia, jaskrawość, nasycenie, wyostrzanie, redukcja szumu, winieta, ziarno, histogram, podgląd przed/po), jasność i kontrast, poziomy, krzywe, barwa i nasycenie, balans kolorów, próg, posteryzacja, odwrócenie, desaturacja, sepia, autokontrast
- **Filtry**: rozmycie gaussowskie, rozmycie ruchu, maska wyostrzająca, szum, pikselizacja, płaskorzeźba, wykrywanie krawędzi
- **Obraz**: zmiana rozmiaru obrazu i płótna, obrót, odbicie, kadrowanie do zaznaczenia, przycinanie przezroczystych krawędzi
- **Pliki**: otwieranie PNG, JPG, WEBP, GIF, BMP, TIFF, SVG, ICO i AVIF; projekt `.icut` zapisuje wszystkie warstwy z ich ustawieniami; eksport do PNG, JPG, WEBP, BMP, TIFF i ICO; schowek; karty; historia z cofaniem
