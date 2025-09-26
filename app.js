// Encryption key for simplistic encryption (should be safely stored or user provided)
const ENCRYPTION_KEY = 'A1B2C3D4E5F6G7H8'; // 16 chars for AES-128

// Helper function to encrypt text (using subtle crypto for AES-GCM)
async function encrypt(text) {
  const enc = new TextEncoder();
  const keyData = enc.encode(ENCRYPTION_KEY);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encryptedContent = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv },
    cryptoKey,
    enc.encode(text)
  );
  // return iv + encrypted content in base64
  const buffer = new Uint8Array(encryptedContent);
  const combined = new Uint8Array(iv.length + buffer.length);
  combined.set(iv);
  combined.set(buffer, iv.length);
  return btoa(String.fromCharCode(...combined));
}

// Helper function to decrypt text
async function decrypt(data) {
  try {
    const combined = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const encryptedContent = combined.slice(12);
    const enc = new TextEncoder();
    const keyData = enc.encode(ENCRYPTION_KEY);
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyData,
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );
    const decryptedContent = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv },
      cryptoKey,
      encryptedContent
    );
    const dec = new TextDecoder();
    return dec.decode(decryptedContent);
  } catch (e) {
    console.error('Decryption failed', e);
    return null;
  }
}

// Load entries from localStorage and decrypt
async function loadEntries() {
  const data = localStorage.getItem('passwordEntries');
  if (!data) return [];
  try {
    const decrypted = await decrypt(data);
    return JSON.parse(decrypted);
  } catch {
    return [];
  }
}

// Save entries with encryption
async function saveEntries(entries) {
  const json = JSON.stringify(entries);
  const encrypted = await encrypt(json);
  localStorage.setItem('passwordEntries', encrypted);
}

// Generate password based on settings
function generatePassword(length, uppercase, lowercase, numbers, symbols) {
  const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const lower = 'abcdefghijklmnopqrstuvwxyz';
  const nums = '0123456789';
  const syms = '!@#$%^&*()-_=+[]{}|;:,.<>?';
  let chars = '';
  if (uppercase) chars += upper;
  if (lowercase) chars += lower;
  if (numbers) chars += nums;
  if (symbols) chars += syms;
  if (!chars) return '';
  let password = '';
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

// Render entries list
async function renderEntries() {
  const entriesDiv = document.getElementById('entries');
  entriesDiv.innerHTML = '';
  const entries = await loadEntries();
  entries.forEach((entry, index) => {
    const el = document.createElement('div');
    el.className = 'entry';
    // mask password by default
    const masked = '•'.repeat(Math.max(6, entry.password.length));
    el.innerHTML = `
      <div class="entry-details">
        <strong>${entry.label}</strong>
        <div class="meta"><span class="password-mask" data-index="${index}">${masked}</span></div>
      </div>
      <div class="entry-actions">
        <button class="show-btn small-btn" data-index="${index}">Show</button>
        <button class="copy-btn small-btn" data-index="${index}">Copy</button>
        <button class="edit-btn" data-index="${index}">Edit</button>
        <button class="delete-btn" data-index="${index}">Delete</button>
      </div>
    `;
    entriesDiv.appendChild(el);
  });

  // Attach handlers for edit/delete buttons
  // edit
  document.querySelectorAll('.edit-btn').forEach(button => {
    button.onclick = async () => {
      const entries = await loadEntries();
      const index = button.getAttribute('data-index');
      const entry = entries[index];
      document.getElementById('label').value = entry.label;
      document.getElementById('password').value = entry.password;
      document.getElementById('entry-form').setAttribute('data-edit-index', index);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });
  // delete
  document.querySelectorAll('.delete-btn').forEach(button => {
    button.onclick = async () => {
      const entries = await loadEntries();
      const index = button.getAttribute('data-index');
      if (!confirm('Delete this entry?')) return;
      entries.splice(index, 1);
      await saveEntries(entries);
      renderEntries();
    };
  });
  // show password
  document.querySelectorAll('.show-btn').forEach(button => {
    button.onclick = async () => {
      const index = button.getAttribute('data-index');
      const entries = await loadEntries();
      const entry = entries[index];
          const span = document.querySelector(`.password-mask[data-index="${index}"]`);
      if (!span) return;
          if (button.textContent === 'Show') {
        span.textContent = entry.password;
        button.textContent = 'Hide';
      } else {
        span.textContent = '•'.repeat(Math.max(6, entry.password.length));
        button.textContent = 'Show';
      }
    };
  });
  // copy password
  document.querySelectorAll('.copy-btn').forEach(button => {
    button.onclick = async () => {
      const index = button.getAttribute('data-index');
      const entries = await loadEntries();
      const entry = entries[index];
      try {
        await navigator.clipboard.writeText(entry.password);
        button.textContent = 'Copied';
        setTimeout(() => (button.textContent = 'Copy'), 1200);
      } catch (e) {
        alert('Copy failed — your browser may block clipboard access.');
      }
    };
  });
}

// Form submit handler to add or update entry
document.getElementById('entry-form').onsubmit = async function(e) {
  e.preventDefault();
  const label = document.getElementById('label').value.trim();
  const password = document.getElementById('password').value.trim();
  if (!label || !password) return alert('Please provide both label and password.');
  let entries = await loadEntries();
  // Check if editing existing entry
  const editIndex = this.getAttribute('data-edit-index');
  if (editIndex !== null) {
    entries[editIndex] = { label, password };
    this.removeAttribute('data-edit-index');
  } else {
    entries.push({ label, password });
  }
  await saveEntries(entries);
  this.reset();
  renderEntries();
};

// Generate password button handler
document.getElementById('generate-btn').onclick = () => {
  const length = +document.getElementById('length').value;
  const uppercase = document.getElementById('uppercase').checked;
  const lowercase = document.getElementById('lowercase').checked;
  const numbers = document.getElementById('numbers').checked;
  const symbols = document.getElementById('symbols').checked;
  const password = generatePassword(length, uppercase, lowercase, numbers, symbols);
  if (!password) {
    alert('Please select at least one character type for password generation.');
    return;
  }
  document.getElementById('generated-password').textContent = password;
  document.getElementById('password').value = password;
};

// Click generated password to copy it
const genPwdEl = document.getElementById('generated-password');
if (genPwdEl) {
  genPwdEl.onclick = async () => {
    const pwd = genPwdEl.textContent;
    if (!pwd) return;
    try {
      await navigator.clipboard.writeText(pwd);
      const old = genPwdEl.textContent;
      genPwdEl.textContent = 'Copied!';
      setTimeout(() => (genPwdEl.textContent = old), 1000);
    } catch (e) {
      alert('Copy failed — your browser may block clipboard access.');
    }
  };
}

// copy password field button
const copyFieldBtn = document.getElementById('copy-field-btn');
if (copyFieldBtn) {
  copyFieldBtn.onclick = async () => {
    const val = document.getElementById('password').value || document.getElementById('generated-password').textContent;
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      const old = copyFieldBtn.textContent;
      copyFieldBtn.textContent = 'Copied';
      setTimeout(() => (copyFieldBtn.textContent = old), 1000);
    } catch (e) {
      alert('Copy failed — your browser may block clipboard access.');
    }
  };
}

// Initial rendering of entries on page load
renderEntries();
