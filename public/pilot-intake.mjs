const form = document.querySelector('#integration-form');
const status = document.querySelector('#intake-status');
let requestId = crypto.randomUUID();
form.addEventListener('input', () => { requestId = crypto.randomUUID(); });
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  const fields = Object.fromEntries(new FormData(form));
  const fieldset = form.querySelector('fieldset');
  fieldset.disabled = true;
  status.textContent = 'Sending request…';
  try {
    const response = await fetch('/api/integration-requests', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...fields,id:requestId}),
    });
    const result = await response.json();
    if (!response.ok || result.id !== requestId) {
      status.textContent = result.message || 'Request could not be confirmed. Please retry.';
      return;
    }
    status.textContent = 'Request received. Reference '+result.id;
    form.reset();
    requestId = crypto.randomUUID();
  } catch {
    status.textContent = 'Receipt unavailable. Retry with the same form to check delivery.';
  } finally {
    fieldset.disabled = false;
  }
});
