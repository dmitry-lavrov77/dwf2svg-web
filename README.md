# DWF → SVG конвертер (веб)

React-фронтенд для конвертации чертежей DWF (W2D-поток) в SVG.
Конвертация выполняется **полностью в браузере** — файл никуда не загружается.

## Запуск

```bash
npm install
npm run dev
```

Откройте адрес, который покажет Vite (обычно http://localhost:5173).

Продакшен-сборка:

```bash
npm run build      # соберёт в dist/
npm run preview    # локальный предпросмотр сборки
```

## Как это работает

1. Пользователь перетаскивает/выбирает `.dwf`-файл.
2. Файл читается как `Uint8Array`.
3. `convertToSvg(data, dictionary)` (порт Delphi-конвертера) разбирает W2D-поток и
   генерирует SVG — распаковка через `pako` (raw deflate + пресет-словарь).
4. SVG показывается в предпросмотре и скачивается по кнопке.

## Структура

```
src/
  App.jsx / App.css / main.jsx   — интерфейс
  converter/
    reader.js       — байтовый поток W2D
    parser.js       — разбор опкодов
    svg.js          — генератор SVG
    colormap.js     — таблица цветов
    convert.js      — convertToSvg(data, dictionary)
    dictionary.bin  — пресет-словарь zlib (подключается как ассет Vite)
```

## Проверка без браузера

```bash
node verify.mjs "путь\к\файлу.dwf" "путь\к\результат.svg"
```
