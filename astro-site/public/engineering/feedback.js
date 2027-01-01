const form = document.getElementById('feedback-form');
const status = document.getElementById('feedback-status');
const send = form.querySelector('button[type="submit"]');

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (send.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  for (const key of Object.keys(fields)) fields[key] = fields[key].trim();

  if (!fields.subject || !fields.message) {
    status.textContent = 'Заполните тему и сообщение.';
    form.elements.namedItem(fields.subject ? 'message' : 'subject').focus();
    return;
  }

  send.disabled = true;
  status.textContent = 'Отправляем сообщение…';
  try {
    const response = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    });
    const result = await response.json();
    if (!response.ok || !result.id) throw new Error(result.error);
    form.reset();
    status.textContent = 'Сообщение принято. Номер обращения: ' + result.id;
  } catch (error) {
    status.textContent = error.message === 'consent'
      ? 'Подтвердите согласие на обработку персональных данных.'
      : error.message === 'invalid'
      ? 'Проверьте тему, сообщение и адрес email.'
      : 'Не удалось отправить сообщение. Попробуйте ещё раз.';
  } finally {
    send.disabled = false;
  }
});
