<?php
if (!defined('ENGINEERING_ASSISTANT')) {
    http_response_code(404);
    exit;
}

$privateConfig = dirname(__DIR__, 2) . '/private/assistant/config.php';
return getenv('OPENAI_API_KEY') ?: (is_file($privateConfig) ? require $privateConfig : 'YOUR_KEY');
