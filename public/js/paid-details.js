(async function () {
  const box = document.getElementById('payment-details');
  const id = new URLSearchParams(location.search).get('session_id');
  if (!box || !id) return;

  try {
    const response = await fetch('/api/paid-details?session_id=' + encodeURIComponent(id), { mode: 'same-origin' });
    if (!response.ok) return;
    const details = await response.json();
    if (!details?.orderNumber) return;
    for (const field of box.querySelectorAll('[data-detail]')) {
      const key = field.dataset.detail;
      if (!Object.hasOwn(details, key)) continue;
      const value = details[key];
      field.textContent = key === 'status' && value === 'Paid' ? 'Payment confirmed' : value || 'Not available';
      field.parentElement.hidden = false;
    }
    box.hidden = false;
  } catch {
    // The static thank-you still works if the lookup fails.
  }
})();
