<?php
declare(strict_types=1);

http_response_code(410);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
echo json_encode(['reply' => 'Напишите нам через форму обратной связи.', 'contact' => '/feedback/'], JSON_UNESCAPED_UNICODE);