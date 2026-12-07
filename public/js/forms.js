/**
 * Shared form helpers: read values, show errors, show a busy button,
 * and connect a form to a JSON API endpoint.
 *
 * Error messages appear in <p data-error-for="fieldName"> elements, and
 * the matching input gets aria-invalid="true" so screen readers know.
 */

/** Returns the form's fields as a plain object { name: value }. */
function getFormValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function clearFormErrors(form) {
  form.querySelectorAll('[data-error-for]').forEach((el) => {
    el.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
}

/** Shows { field: message } errors and focuses the first invalid field. */
function showFieldErrors(form, fields = {}) {
  let firstInvalid = null;
  for (const [name, message] of Object.entries(fields)) {
    const output = form.querySelector(`[data-error-for="${name}"]`);
    const input = form.elements.namedItem(name);
    if (output) output.textContent = message;
    if (input && input.setAttribute) {
      input.setAttribute('aria-invalid', 'true');
      firstInvalid = firstInvalid || input;
    }
  }
  if (firstInvalid) firstInvalid.focus();
}

function showAlert(alertEl, message, type = 'error') {
  if (!alertEl) return;
  alertEl.textContent = message;
  alertEl.className = `alert alert--${type}`;
  alertEl.hidden = false;
}

function hideAlert(alertEl) {
  if (!alertEl) return;
  alertEl.hidden = true;
  alertEl.textContent = '';
}

/** Disables the submit button while a request is running. */
function setFormBusy(form, busy, busyLabel = 'Please wait…') {
  const button = form.querySelector('[type="submit"]');
  form.setAttribute('aria-busy', String(busy));
  if (!button) return;
  if (busy) {
    button.dataset.label = button.textContent;
    button.textContent = busyLabel;
    button.disabled = true;
  } else {
    button.textContent = button.dataset.label || button.textContent;
    button.disabled = false;
  }
}

/**
 * Submits a form to a JSON API without reloading the page.
 *
 * options:
 *   url, method       where to send it (method defaults to POST)
 *   alertEl           element for the overall success/error message
 *   busyLabel         button text while waiting
 *   validate(values)  optional quick browser-side check; return
 *                     { error, fields } to stop, or null to continue
 *   onSuccess(result, values)  runs after a successful response
 */
function handleJsonForm(form, { url, method = 'POST', alertEl, busyLabel, validate, onSuccess }) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearFormErrors(form);
    hideAlert(alertEl);

    const values = getFormValues(form);
    const problem = validate ? validate(values) : null;
    if (problem) {
      showAlert(alertEl, problem.error);
      showFieldErrors(form, problem.fields);
      return;
    }

    setFormBusy(form, true, busyLabel);
    try {
      const result = await sendJson(url, method, values);
      setFormBusy(form, false);
      await onSuccess(result, values);
    } catch (err) {
      setFormBusy(form, false);
      showAlert(alertEl, err.message);
      showFieldErrors(form, err.fields);
    }
  });
}

/** Browser-side check used by every "confirm password" field. */
function checkPasswordsMatch(password, confirmPassword) {
  if (password && password !== confirmPassword) {
    return {
      error: 'Please fix the highlighted fields.',
      fields: { confirmPassword: 'Passwords do not match.' },
    };
  }
  return null;
}
