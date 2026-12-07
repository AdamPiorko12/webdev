/**
 * Profile page (private/profile.html): view and edit profile details,
 * change password and delete the account.
 * The server only sends this page to logged-in users.
 */

const detailsForm = document.getElementById('details-form');
const passwordForm = document.getElementById('password-form');
const deleteForm = document.getElementById('delete-form');
const summaryEl = document.querySelector('[data-profile-summary]');

/** "2026-12-05 21:02:27" (UTC, from SQLite) -> "5 December 2026" */
function formatJoinDate(sqliteDate) {
  const date = new Date(`${sqliteDate.replace(' ', 'T')}Z`);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-IE', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Puts the user's data on the page. textContent/value never run HTML. */
function showProfile(user) {
  const name = user.displayName || user.username;
  const joined = formatJoinDate(user.createdAt);
  summaryEl.textContent = `Hi, ${name}. Member since ${joined}.`;

  detailsForm.elements.username.value = user.username;
  detailsForm.elements.email.value = user.email;
  detailsForm.elements.displayName.value = user.displayName;
  detailsForm.elements.bio.value = user.bio;
}

async function loadProfile() {
  try {
    const { user } = await fetchJson('/api/profile');
    showProfile(user);
  } catch (err) {
    if (err.status === 401) {
      // Session expired while the page was open.
      window.location.assign('/login?next=/profile');
      return;
    }
    summaryEl.textContent = '';
    showAlert(document.getElementById('details-alert'), `Could not load your profile. ${err.message}`);
  }
}

handleJsonForm(detailsForm, {
  url: '/api/profile',
  method: 'PUT',
  alertEl: document.getElementById('details-alert'),
  busyLabel: 'Saving…',
  onSuccess: ({ user, message }) => {
    showProfile(user);
    showAlert(document.getElementById('details-alert'), message, 'success');
  },
});

handleJsonForm(passwordForm, {
  url: '/api/profile/password',
  method: 'PUT',
  alertEl: document.getElementById('password-alert'),
  busyLabel: 'Changing…',
  validate: ({ newPassword, confirmPassword }) => checkPasswordsMatch(newPassword, confirmPassword),
  onSuccess: ({ message }) => {
    passwordForm.reset();
    showAlert(document.getElementById('password-alert'), message, 'success');
  },
});

handleJsonForm(deleteForm, {
  url: '/api/profile',
  method: 'DELETE',
  alertEl: document.getElementById('delete-alert'),
  busyLabel: 'Deleting…',
  validate: ({ confirmDelete }) =>
    confirmDelete
      ? null
      : {
          error: 'Please confirm before deleting your account.',
          fields: { confirmDelete: 'Tick this box to confirm.' },
        },
  onSuccess: () => window.location.assign('/?notice=account-deleted'),
});

loadProfile();
