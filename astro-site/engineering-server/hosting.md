# Развёртывание формы и распознавания

Для публичного запуска нужен российский сервер с Linux, Node.js, Python и возможностью поставить Tesseract. Nginx отдаёт статические страницы и пересылает запросы `/api/` серверному процессу на том же компьютере.

## Установка на Debian или Ubuntu

В каталоге `site` выполните сборку и установите зависимости. Пакеты распознавания и языковые модели скачиваются на этапе установки. Загружаемые посетителями файлы при распознавании остаются на сервере.

```sh
npm ci
npm run build
sudo apt-get install python3-venv tesseract-ocr tesseract-ocr-rus tesseract-ocr-eng
python3 -m venv .venv
.venv/bin/pip install -r engineering-server/requirements.txt
tesseract --list-langs
```

Для приложения используйте отдельную системную учётную запись. Подготовьте закрытую папку для обращений и выдайте этой учётной записи доступ. В конфигурации сервиса задайте переменные окружения и команду запуска.

```sh
export ENGINEERING_PUBLIC_ORIGIN=https://example.ru
export ENGINEERING_FEEDBACK_DIR=/var/lib/engineering-assistant/feedback
export ENGINEERING_PORT=4325
export STROY_PDF_PYTHON=/srv/engineering-assistant/site/.venv/bin/python
node engineering-server/server.cjs
```

Перед публикацией завершите тексты политики и согласия. При выпуске новой редакции согласия обновите её идентификатор в форме `feedback.astro`, архивной форме и обработчике `feedback.cjs`. Обращения записываются с временем UTC и версией согласия в `feedback.jsonl` внутри закрытой папки. Настройте права доступа, срок хранения и удаление записей, включая резервные копии.

## Связь с веб-сервером

В HTTPS-блоке Nginx укажите путь к опубликованной сборке. Передавайте заголовок хоста и отключите буферизацию загрузок на прокси, чтобы файлы шли потоком в обработчик.

```nginx
root /srv/engineering-assistant/site/dist;
index index.html;

location / {
    try_files $uri $uri/ =404;
}

location /api/ {
    client_max_body_size 50m;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_request_buffering off;
    proxy_read_timeout 190s;
    proxy_pass http://127.0.0.1:4325;
}
```

Каталог обращения, файлы обработчиков и среда Python хранятся вне корня Nginx. На сервере можно ограничить исходящие соединения учётной записи приложения после установки зависимостей. PDF обрабатывается pypdf и PDFium, сканы — локальным Tesseract. Обработка передаёт документы через потоки и выдаёт результат в браузер.

На домене проверьте отправку тестового обращения с согласием, извлечение из PDF с текстовым слоем, распознавание русского текста в PNG и сканированном PDF, чтение DOCX и экспорт XLSX. Для проверки используйте документы без персональных данных.
