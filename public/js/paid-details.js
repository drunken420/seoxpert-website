(async function () {
  const box = document.getElementById('payment-details');
  const id = new URLSearchParams(location.search).get('session_id');
  if (!box || !id) return;

  const url = '/api/paid-details?session_id=' + encodeURIComponent(id);
  const fields = box.querySelectorAll('[data-detail]');

  async function update(rechecksLeft, pending = false) {
    try {
      const response = await fetch(url, { mode: 'same-origin' });
      if (response.ok) {
        const details = await response.json();
        if (!details?.status) return;
        box.hidden = false;
        for (const field of fields) {
          const key = field.dataset.detail;
          const visible = Object.hasOwn(details, key);
          field.parentElement.hidden = !visible;
          if (visible) {
            const value = details[key] || 'Not available';
            if (field.textContent !== value) field.textContent = value;
          }
        }
        pending = details.status === 'Waiting for your bank';
      } else if (response.status < 500) {
        return;
      }
    } catch {
      // Keep the last status on a temporary lookup failure.
    }
    if (pending && rechecksLeft > 0) {
      setTimeout(() => update(rechecksLeft - 1, pending), 10000);
    }
  }

  await update(6);
})();
