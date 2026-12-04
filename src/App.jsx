import React, { useEffect, useRef, useState } from 'react';
import { convertToSvg } from './converter/convert.js';
import dictUrl from './converter/dictionary.bin?url';

export default function App() {
  const [dictionary, setDictionary] = useState(null);
  const [fileName, setFileName] = useState('');
  const [svg, setSvg] = useState('');
  const [converting, setConverting] = useState(false);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    fetch(dictUrl)
      .then((r) => r.arrayBuffer())
      .then((buf) => {
        const dict = new Uint8Array(buf);
        if (dict.length < 11476) {
          setError('Ошибка загрузки словаря: получено ' + dict.length + ' байт (ожидалось 13524). Похоже, сервер отдаёт index.html вместо dictionary.bin.');
          return;
        }
        setDictionary(dict);
      })
      .catch((e) => setError('Не удалось загрузить словарь: ' + (e && e.message ? e.message : e)));
  }, []);

  async function handleFile(file) {
    if (!file) return;
    if (!dictionary) {
      setError('Словарь ещё загружается, попробуйте через секунду.');
      return;
    }
    try {
      setConverting(true);
      setError('');
      const buf = await file.arrayBuffer();
      const data = new Uint8Array(buf);
      const result = convertToSvg(data, dictionary);
      setSvg(result);
      setFileName(file.name);
    } catch (e) {
      setError('Ошибка конвертации: ' + (e && e.message ? e.message : String(e)));
      setSvg('');
    } finally {
      setConverting(false);
    }
  }

  function handleDownload() {
    if (!svg) return;
    const base = (fileName || 'drawing').replace(/\.dwf$/i, '');
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = base + '.svg';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function onDrop(e) {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) handleFile(file);
  }

  return (
    <div className="app">
      <header className="header">
        <h1>DWF → SVG конвертер</h1>
        <p className="subtitle">
          Загрузите чертёж DWF (W2D-поток) — получите SVG для скачивания. Конвертация выполняется
          полностью в браузере.
        </p>
      </header>

      <div
        className={'dropzone' + (dragging ? ' dragging' : '')}
        onClick={() => inputRef.current && inputRef.current.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".dwf"
          style={{ display: 'none' }}
          onChange={(e) => handleFile(e.target.files && e.target.files[0])}
        />
        <div className="dropzone-icon">⬆️</div>
        <div className="dropzone-text">
          Перетащите файл сюда или нажмите, чтобы выбрать
        </div>
        <div className="dropzone-hint">Поддерживается формат .dwf (сырой W2D-поток)</div>
      </div>

      {converting && <div className="status">Конвертация…</div>}
      {error && <div className="error">{error}</div>}

      {svg && !converting && (
        <div className="result">
          <div className="result-bar">
            <span className="result-name">{fileName}</span>
            <span className="result-size">{new Blob([svg]).size.toLocaleString('ru-RU')} байт</span>
            <button className="download-btn" onClick={handleDownload}>
              Скачать SVG
            </button>
          </div>
          <div className="preview" dangerouslySetInnerHTML={{ __html: svg }} />
        </div>
      )}
    </div>
  );
}
